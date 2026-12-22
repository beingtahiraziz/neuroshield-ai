# Store

`auth.tsx` provides authenticated user and token state. `live.tsx` manages
the live verdict feed, using the WebSocket where supported and the REST
polling fallback otherwise. Filters that are specific to one page remain
local to that page.
