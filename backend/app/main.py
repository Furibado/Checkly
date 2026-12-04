from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .crud import RelatedRecordsExist
from .routers import assignments, auth, reviews, submissions

app = FastAPI(title="Checkly API", version="0.3.0")
app.include_router(auth.router, prefix="/api")
app.include_router(assignments.router, prefix="/api")
app.include_router(submissions.router, prefix="/api")
app.include_router(reviews.router, prefix="/api")


@app.exception_handler(RelatedRecordsExist)
def handle_conflict(_request: Request, error: RelatedRecordsExist) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(error)})


@app.exception_handler(RequestValidationError)
def handle_invalid_request(_request: Request, error: RequestValidationError) -> JSONResponse:
    # Do not echo request values such as passwords in validation responses.
    detail = [{"loc": item["loc"], "msg": item["msg"], "type": item["type"]} for item in error.errors()]
    return JSONResponse(status_code=422, content={"detail": detail})


frontend = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (frontend / "index.html").is_file():
    app.mount("/assets", StaticFiles(directory=frontend / "assets"), name="frontend-assets")

    @app.get("/{path:path}", include_in_schema=False)
    def frontend_page(path: str):
        if path in {"favicon.svg", "icons.svg"}:
            return FileResponse(frontend / path)
        if path == "api" or path.startswith("api/") or "." in path.rsplit("/", 1)[-1]:
            raise HTTPException(404, "Страница не найдена.")
        return FileResponse(frontend / "index.html", headers={"Cache-Control": "no-cache"})
