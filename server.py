"""Flask Slave node for the distributed eigenvalue laboratory."""

from __future__ import annotations

import socket
import time
from datetime import datetime, timezone

import numpy as np
from flask import Flask, jsonify, render_template, request

app = Flask(__name__, static_folder="static", template_folder="static")

MATRIX_BD1 = [
    [-600, 500, 50, 250, 100, 200, 50, 30, 50, 200],
    [500, -600, 50, 50, 250, 100, 80, 60, 150, 40],
    [50, 50, -525, 200, 50, 40, 100, 70, 200, 25],
    [250, 50, 200, -475, 10, 70, 40, 25, 30, 50],
    [100, 250, 50, 10, -425, 100, 150, 40, 100, 250],
    [200, 100, 40, 70, 100, -380, 100, 60, 30, 45],
    [50, 80, 100, 40, 150, 100, -300, 80, 65, 30],
    [30, 60, 70, 25, 40, 60, 80, -250, 100, 90],
    [50, 150, 200, 30, 100, 30, 65, 100, -70, 200],
    [200, 40, 25, 50, 250, 45, 30, 90, 200, -20],
]


def _timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "server_node": socket.gethostname()})


@app.post("/api/eigenvalue")
def eigenvalue():
    events = []

    def record(event: str, message: str) -> None:
        entry = {"event": event, "message": message, "timestamp": _timestamp()}
        events.append(entry)
        print(f"[{entry['timestamp']}] Slave: {message}", flush=True)

    record("request_received", "отримання запиту.")
    record("computation_started", "початок обчислень L2.")

    try:
        matrix = np.asarray(MATRIX_BD1, dtype=np.float64)
        started = time.perf_counter()
        eigenvalues = np.linalg.eigvalsh(matrix)
        elapsed_ms = (time.perf_counter() - started) * 1000
        record("computation_finished", "завершення обчислень L2.")
        record("response_sending", "надсилання результату L2.")

        return jsonify(
            {
                "status": "success",
                "server_node": socket.gethostname(),
                "dimension": int(matrix.shape[0]),
                "eigenvalues": eigenvalues.tolist(),
                "largest_eigenvalue": float(eigenvalues[-1]),
                "execution_time_ms": elapsed_ms,
                "events": events,
            }
        )
    except (ValueError, np.linalg.LinAlgError) as error:
        record("computation_failed", f"помилка обчислення L2: {error}")
        return jsonify(
            {
                "status": "error",
                "error": "Не вдалося обчислити власні числа матриці.",
                "server_node": socket.gethostname(),
                "dimension": len(MATRIX_BD1),
                "events": events,
            }
        ), 500


if __name__ == "__main__":
    print("Slave Flask server listening on 0.0.0.0:8000", flush=True)
    app.run(host="0.0.0.0", port=8000, threaded=True)
