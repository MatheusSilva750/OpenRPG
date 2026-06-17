import os
from fastapi import FastAPI, Request, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import httpx

app = FastAPI(title="OpenRPG API Gateway")

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CHARACTER_SERVICE_URL = os.getenv("CHARACTER_SERVICE_URL", "http://localhost:8002")
CAMPAIGN_SERVICE_URL = os.getenv("CAMPAIGN_SERVICE_URL", "http://localhost:8003")
COMBAT_SERVICE_URL = os.getenv("COMBAT_SERVICE_URL", "http://localhost:8004")
AI_DM_SERVICE_URL = os.getenv("AI_DM_SERVICE_URL", "http://localhost:8005")

client = httpx.AsyncClient()

@app.on_event("shutdown")
async def shutdown_event():
    await client.aclose()

async def forward_request(service_url: str, path: str, request: Request) -> Response:
    url = f"{service_url}/{path}"
    
    # Extract query params
    params = dict(request.query_params)
    
    # Get request body if present
    body = await request.body()
    headers = dict(request.headers)
    
    # Remove host header to avoid routing loops
    if "host" in headers:
        del headers["host"]
        
    try:
        response = await client.request(
            method=request.method,
            url=url,
            headers=headers,
            params=params,
            content=body,
            timeout=180.0
        )
        return Response(
            content=response.content,
            status_code=response.status_code,
            headers=dict(response.headers)
        )
    except httpx.HTTPError as e:
        raise HTTPException(status_code=500, detail=f"Gateway routing error: {str(e)}")

@app.api_route("/api/character", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
@app.api_route("/api/character/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
async def route_character(request: Request, path: str = ""):
    full_path = f"character/{path}" if path else "character"
    return await forward_request(CHARACTER_SERVICE_URL, full_path, request)

@app.api_route("/api/campaign", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
@app.api_route("/api/campaign/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
async def route_campaign(request: Request, path: str = ""):
    full_path = f"campaign/{path}" if path else "campaign"
    return await forward_request(CAMPAIGN_SERVICE_URL, full_path, request)

@app.api_route("/api/combat", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
@app.api_route("/api/combat/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
async def route_combat(request: Request, path: str = ""):
    return await forward_request(COMBAT_SERVICE_URL, path, request)

@app.api_route("/api/ai-dm", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
@app.api_route("/api/ai-dm/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
async def route_ai_dm(request: Request, path: str = ""):
    return await forward_request(AI_DM_SERVICE_URL, path, request)

@app.get("/health")
async def health():
    return {"status": "ok"}
