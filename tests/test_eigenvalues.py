import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from server import MATRIX_BD1, app


ROOT = Path(__file__).resolve().parents[1]
MATRIX_BD2 = [
    [-100, 50, 10, 25, 30],
    [50, -60, 5, 10, 25],
    [10, 5, -50, 20, 50],
    [25, 10, 20, -40, 10],
    [30, 25, 50, 10, -10],
]


@pytest.fixture()
def client():
    app.config.update(TESTING=True)
    with app.test_client() as test_client:
        yield test_client


def test_slave_endpoint_returns_eigvalsh_result(client):
    response = client.post("/api/eigenvalue", json={})
    payload = response.get_json()

    expected = np.linalg.eigvalsh(np.asarray(MATRIX_BD1, dtype=float))
    assert response.status_code == 200
    assert payload["status"] == "success"
    assert payload["dimension"] == 10
    assert len(payload["eigenvalues"]) == 10
    assert payload["eigenvalues"] == pytest.approx(expected.tolist(), abs=1e-10)
    assert payload["largest_eigenvalue"] == pytest.approx(expected[-1], abs=1e-10)
    assert payload["largest_eigenvalue"] == pytest.approx(624.3904885786, abs=1e-9)
    assert payload["execution_time_ms"] >= 0
    assert payload["server_node"]
    assert [event["event"] for event in payload["events"]] == [
        "request_received",
        "computation_started",
        "computation_finished",
        "response_sending",
    ]


def test_health_endpoint(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"


def test_jacobi_worker_matches_numpy():
    if not shutil.which("node"):
        pytest.skip("Node.js is unavailable; browser-side worker check is documented.")
    script = """
      const { jacobiEigenvalues } = require('./static/eigen_worker.js');
      const matrix = JSON.parse(process.argv[1]);
      process.stdout.write(JSON.stringify(jacobiEigenvalues(matrix)));
    """
    completed = subprocess.run(
        ["node", "-e", script, json.dumps(MATRIX_BD2)],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    actual = json.loads(completed.stdout)
    expected = np.linalg.eigvalsh(np.asarray(MATRIX_BD2, dtype=float))
    assert actual == pytest.approx(expected.tolist(), abs=1e-9)
    assert actual[-1] == pytest.approx(52.7577351761, abs=1e-9)


def test_l3_formula_all_branches():
    if not shutil.which("node"):
        pytest.skip("Node.js is unavailable; formula branch is covered by browser use.")
    script = """
      const { calculateL3 } = require('./static/distributed_math.js');
      process.stdout.write(JSON.stringify([
        calculateL3(4, 3), calculateL3(3, 4), calculateL3(3, 3)
      ]));
    """
    completed = subprocess.run(
        ["node", "-e", script],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    results = json.loads(completed.stdout)
    assert [result["L3"] for result in results] == [48, 48, 27]
    assert "L1 > L2" in results[0]["formula"]
    assert "L1 < L2" in results[1]["formula"]
    assert "L1 = L2" in results[2]["formula"]


def test_control_l3_from_computed_matrix_eigenvalues():
    local_values = np.linalg.eigvalsh(np.asarray(MATRIX_BD2, dtype=float))
    remote_values = np.linalg.eigvalsh(np.asarray(MATRIX_BD1, dtype=float))
    l1 = float(local_values[-1])
    l2 = float(remote_values[-1])
    assert l1 < l2
    assert l1 * l2**2 == pytest.approx(20568314.350184, abs=1e-5)


def test_binary_semaphore_signal_failure_and_timeout():
    if not shutil.which("node"):
        pytest.skip("Node.js is unavailable; semaphore is exercised by browser lab 6.")
    script = """
      const { BinarySemaphore } = require('./static/semaphore.js');
      (async () => {
        const semaphore = new BinarySemaphore(0);
        const waiting = semaphore.acquire(100);
        semaphore.release();
        await waiting;
        const failed = new BinarySemaphore(0);
        failed.fail(new Error('network failure'));
        let failure = '';
        try { await failed.acquire(); } catch (error) { failure = error.message; }
        const timeout = new BinarySemaphore(0);
        let timedOut = false;
        try { await timeout.acquire(5); } catch (error) { timedOut = error.message.includes('вичерпано'); }
        process.stdout.write(JSON.stringify({ value: semaphore.value, failure, timedOut }));
      })().catch((error) => { console.error(error); process.exit(1); });
    """
    completed = subprocess.run(
        ["node", "-e", script],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    actual = json.loads(completed.stdout)
    assert actual == {"value": 0, "failure": "network failure", "timedOut": True}
