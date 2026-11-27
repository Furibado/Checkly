from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .crud import RelatedRecordsExist
from .routers import assignments, auth, reviews, submissions

app = FastAPI(title="Checkly API", version="0.2.0")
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
