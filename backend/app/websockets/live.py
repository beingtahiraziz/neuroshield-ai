"""WebSocket live feed — Phase 5: /ws/live endpoint.

Clients connect and receive every scored verdict as JSON the moment a flow
is scored (see ``POST /api/v1/flows/score``). The endpoint itself only
holds the connection open and echoes client pings; all fan-out and
backpressure live in :mod:`app.websockets.broadcaster`.

Mounting note: the app's ``main.py`` is owned by another agent in this
phase, so this router is wired in from ``app/api/v1/flows.py`` (which
appends these routes to its own router). The app therefore serves the feed
at ``/api/v1/ws/live``; moving this one router into ``main.py`` serves it
at the canonical ``/ws/live``. Both paths serve the same handler.
"""
from __future__ import annotations

import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from .broadcaster import broadcaster

logger = logging.getLogger(__name__)

router = APIRouter()


@router.websocket("/ws/live")
async def live_feed(websocket: WebSocket) -> None:
    await broadcaster.connect(websocket)
    try:
        while True:
            # Clients may send pings / subscribe filters; anything received
            # is acknowledged so a client can verify the link is alive.
            raw = await websocket.receive_text()
            try:
                payload = json.loads(raw)
            except json.JSONDecodeError:
                payload = {"text": raw}
            if isinstance(payload, dict) and payload.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        await broadcaster.disconnect(websocket)
