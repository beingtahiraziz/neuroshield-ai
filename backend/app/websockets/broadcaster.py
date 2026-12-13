"""Broadcast helper — Phase 5.

Fan-out of scored verdicts to connected dashboard clients, with explicit
backpressure handling for flood traffic:

* Every connection gets its own bounded ``asyncio.Queue`` (default 100
  messages). A slow consumer can never grow memory without bound.
* When a client's queue is full, the OLDEST queued message is dropped to
  make room (``drop_oldest``) and a per-client drop counter is incremented.
  Live verdicts are a stream, not a log: a stale verdict is less useful
  than the newest one.
* If a client drops more than ``MAX_DROPS_BEFORE_DISCONNECT`` messages
  (default 200), it is treated as too slow and disconnected — a single
  dead dashboard must not stall the broadcaster.
* One sender task per connection drains its queue; a send failure removes
  the connection immediately.

All policy constants are module-level so tests and operators can see and
tune them; nothing about backpressure is silent (drops are counted and
exposed via :meth:`Broadcaster.stats`).
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)

# Backpressure policy (see module docstring).
QUEUE_MAXSIZE = 100
MAX_DROPS_BEFORE_DISCONNECT = 200


class _Client:
    def __init__(self, websocket: WebSocket) -> None:
        self.websocket = websocket
        self.queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=QUEUE_MAXSIZE)
        self.dropped = 0
        self.sent = 0
        self.sender_task: asyncio.Task | None = None


class Broadcaster:
    """Holds live WebSocket connections and fans verdicts out to them."""

    def __init__(self) -> None:
        self._clients: dict[WebSocket, _Client] = {}
        self._lock = asyncio.Lock()

    @property
    def connections(self) -> list[WebSocket]:
        return list(self._clients.keys())

    def __len__(self) -> int:
        return len(self._clients)

    def stats(self) -> dict[str, Any]:
        return {
            "connections": len(self._clients),
            "total_dropped": sum(c.dropped for c in self._clients.values()),
            "total_sent": sum(c.sent for c in self._clients.values()),
        }

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        client = _Client(websocket)
        async with self._lock:
            self._clients[websocket] = client
        client.sender_task = asyncio.create_task(self._sender(client))
        logger.info("ws client connected (%d total)", len(self._clients))

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            client = self._clients.pop(websocket, None)
        if client is not None and client.sender_task is not None:
            client.sender_task.cancel()
        logger.info("ws client disconnected (%d total)", len(self._clients))

    async def _sender(self, client: _Client) -> None:
        try:
            while True:
                message = await client.queue.get()
                await client.websocket.send_json(message)
                client.sent += 1
        except (
            asyncio.CancelledError,
            Exception,  # noqa: BLE001 - sender must end on any send failure
        ):
            await self.disconnect(client.websocket)

    async def broadcast(self, message: dict[str, Any]) -> dict[str, Any]:
        """Send ``message`` to every connected client (drop-oldest on full).

        Returns a summary: how many clients received it, how many messages
        were dropped, and which clients were disconnected for being slow.
        """
        delivered = 0
        dropped = 0
        disconnected: list[WebSocket] = []
        async with self._lock:
            clients = list(self._clients.values())
        for client in clients:
            if client.queue.full():
                try:
                    client.queue.get_nowait()  # drop oldest
                    client.dropped += 1
                    dropped += 1
                except asyncio.QueueEmpty:
                    pass
            try:
                client.queue.put_nowait(message)
                delivered += 1
            except asyncio.QueueFull:  # pragma: no cover - guarded by drop above
                client.dropped += 1
                dropped += 1
            if client.dropped >= MAX_DROPS_BEFORE_DISCONNECT:
                disconnected.append(client.websocket)
        for ws in disconnected:
            logger.warning(
                "disconnecting slow ws client after %d dropped messages",
                MAX_DROPS_BEFORE_DISCONNECT,
            )
            try:
                await ws.close(code=1013)
            except Exception:  # noqa: BLE001 - closing a dead socket is best-effort
                logger.debug("slow ws client already gone; close skipped")
            await self.disconnect(ws)
        return {
            "delivered": delivered,
            "dropped": dropped,
            "disconnected_slow": len(disconnected),
        }


# Process-wide singleton used by the live endpoint and the flows API.
broadcaster = Broadcaster()
