"""Optional, user initiated public IP reputation lookup."""

import ipaddress
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.rate_limit import rate_limit
from app.core.rbac import require_role

router = APIRouter(prefix="/integrations", tags=["integrations"])
_STAFF = Depends(require_role("admin", "instructor"))
_LIMIT = Depends(rate_limit("reputation_check"))


class CheckRequest(BaseModel):
    ip_address: str


@router.get("/status")
def status() -> dict:
    return {
        "abuseipdb": {"configured": bool(os.getenv("ABUSEIPDB_API_KEY", "").strip())}
    }


@router.post("/abuseipdb/check", dependencies=[_STAFF, _LIMIT])
def check_ip(payload: CheckRequest) -> dict:
    key = os.getenv("ABUSEIPDB_API_KEY", "").strip()
    if not key:
        raise HTTPException(
            status_code=503, detail="AbuseIPDB is not configured on the server"
        )
    try:
        ip = ipaddress.ip_address(payload.ip_address.strip())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Enter a valid IP address") from exc
    if not ip.is_global:
        raise HTTPException(
            status_code=422, detail="Only public IP addresses can be checked"
        )

    query = urlencode({"ipAddress": str(ip), "maxAgeInDays": 90})
    request = Request(
        f"https://api.abuseipdb.com/api/v2/check?{query}",
        headers={"Key": key, "Accept": "application/json"},
    )
    try:
        with urlopen(request, timeout=6) as response:
            data = json.load(response).get("data", {})
    except HTTPError as exc:
        if exc.code == 429:
            raise HTTPException(
                status_code=429, detail="Provider quota reached; try again later"
            ) from exc
        raise HTTPException(
            status_code=502, detail="Reputation provider rejected the request"
        ) from exc
    except (URLError, TimeoutError, ValueError, OSError) as exc:
        raise HTTPException(
            status_code=502, detail="Reputation provider is unavailable"
        ) from exc
    return {
        "ip_address": str(ip),
        "abuse_confidence_score": data.get("abuseConfidenceScore"),
        "total_reports": data.get("totalReports"),
        "country_code": data.get("countryCode"),
        "last_reported_at": data.get("lastReportedAt"),
        "source": "AbuseIPDB",
    }
