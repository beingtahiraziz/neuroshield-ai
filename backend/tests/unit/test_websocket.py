"""Tests for the /ws/live feed and broadcaster backpressure.

The broadcaster tests use a clearly-labelled TEST DOUBLE (FakeWebSocket)
— a stub standing in for a real dashboard socket in tests only. It is
never used in production code and produces no verdicts.
"""

import asyncio

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.websockets import broadcaster as bc
from app.websockets.broadcaster import Broadcaster
from app.websockets.live import router as live_router


class FakeWebSocket:
    """TEST DOUBLE for a dashboard socket (tests only)."""

    def __init__(self, block_sends: bool = False):
        self.sent: list = []
        self.accepted = False
        self.closed = False
        self.close_code = None
        self.block_sends = block_sends
        self._release = asyncio.Event()

    async def accept(self):
        self.accepted = True

    async def send_json(self, message):
        if self.block_sends:
            await self._release.wait()
        self.sent.append(message)

    async def close(self, code: int = 1000):
        self.closed = True
        self.close_code = code

    def release(self):
        self._release.set()


def test_live_router_serves_ws_live_at_root():
    """The canonical /ws/live path works when the router is mounted at root
    (the one-line main.py wiring for the orchestrator)."""
    app = FastAPI()
    app.include_router(live_router)
    client = TestClient(app)
    with client.websocket_connect("/ws/live") as ws:
        ws.send_text('{"type": "ping"}')
        assert ws.receive_json() == {"type": "pong"}


def test_ws_receives_verdict_on_score(
    client, authed, score_row, clean_detection_state, model_available
):
    with client.websocket_connect("/ws/live") as ws:
        ws.send_text('{"type": "ping"}')
        assert ws.receive_json() == {"type": "pong"}
        posted = client.post(
            "/api/v1/flows/score",
            json={"features": score_row("BENIGN")},
            headers=authed,
        )
        assert posted.status_code == 200
        msg = ws.receive_json()
        assert msg["type"] == "verdict"
        assert msg["flow_id"] == posted.json()["flow_id"]
        assert msg["verdict"] == "BENIGN"


def test_broadcaster_drop_oldest_on_full_queue(monkeypatch):
    """Backpressure: a full per-client queue drops the OLDEST message."""
    monkeypatch.setattr(bc, "QUEUE_MAXSIZE", 3)
    bus = Broadcaster()
    fake = FakeWebSocket()
    client = bc._Client(fake)
    bus._clients[fake] = client  # bypass connect() (no sender task)
    asyncio.run(bus.broadcast({"n": 1}))
    asyncio.run(bus.broadcast({"n": 2}))
    asyncio.run(bus.broadcast({"n": 3}))
    summary = asyncio.run(bus.broadcast({"n": 4}))
    assert summary["dropped"] == 1
    queued = [client.queue.get_nowait() for _ in range(client.queue.qsize())]
    assert queued == [{"n": 2}, {"n": 3}, {"n": 4}]
    assert client.dropped == 1


def test_broadcaster_disconnects_slow_client(monkeypatch):
    """A client that keeps dropping messages is disconnected (too slow)."""
    monkeypatch.setattr(bc, "QUEUE_MAXSIZE", 2)
    monkeypatch.setattr(bc, "MAX_DROPS_BEFORE_DISCONNECT", 2)
    bus = Broadcaster()
    fake = FakeWebSocket()
    client = bc._Client(fake)
    bus._clients[fake] = client
    asyncio.run(bus.broadcast({"n": 1}))
    asyncio.run(bus.broadcast({"n": 2}))
    summary = asyncio.run(bus.broadcast({"n": 3}))
    assert summary["dropped"] == 1
    summary = asyncio.run(bus.broadcast({"n": 4}))
    assert summary["disconnected_slow"] == 1
    assert fake.closed
    assert len(bus) == 0


def test_broadcaster_stats_counts_connections_and_drops(monkeypatch):
    monkeypatch.setattr(bc, "QUEUE_MAXSIZE", 1)
    bus = Broadcaster()
    fake = FakeWebSocket()
    bus._clients[fake] = bc._Client(fake)
    asyncio.run(bus.broadcast({"n": 1}))
    asyncio.run(bus.broadcast({"n": 2}))
    stats = bus.stats()
    assert stats["connections"] == 1
    assert stats["total_dropped"] == 1
