"use strict";

const MATRIX5 = [
  [-100, 50, 10, 25, 30],
  [50, -60, 5, 10, 25],
  [10, 5, -50, 20, 50],
  [25, 10, 20, -40, 10],
  [30, 25, 50, 10, -10],
];

const MATRIX10 = [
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
];

const REQUEST_TIMEOUT_MS = 15000;
const logEntries = [];
let latestResults = null;
let sequence = 0;

const byId = (id) => document.getElementById(id);
const formatNumber = (number) => Number(number).toPrecision(12);
const formatDuration = (milliseconds) => `${Number(milliseconds).toFixed(3)} мс`;

function renderMatrix(containerId, matrix) {
  const table = document.createElement("table");
  table.className = `matrix-table${matrix.length > 5 ? " matrix-table-large" : ""}`;
  const body = document.createElement("tbody");
  matrix.forEach((row) => {
    const tr = document.createElement("tr");
    row.forEach((value) => {
      const td = document.createElement("td");
      td.textContent = String(value);
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  table.appendChild(body);
  byId(containerId).replaceChildren(table);
}

function renderEigenvalues(containerId, countId, values) {
  const list = byId(containerId);
  list.classList.remove("empty");
  list.replaceChildren(...values.map((value, index) => {
    const chip = document.createElement("span");
    chip.className = "eigen-value";
    chip.textContent = `λ${index + 1} = ${formatNumber(value)}`;
    return chip;
  }));
  byId(countId).textContent = `${values.length} значень`;
}

function setStatus(id, message, state = "") {
  const element = byId(id);
  element.textContent = message;
  element.classList.remove("success", "error");
  if (state) element.classList.add(state);
}

function runJacobi(matrix) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("/static/eigen_worker.js");
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.status === "success") resolve(data);
      else reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "Помилка Web Worker."));
    };
    worker.postMessage({ matrix });
  });
}

async function requestL2() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch("/api/eigenvalue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok || data.status !== "success") {
      throw new Error(data.error || `Сервер повернув HTTP ${response.status}.`);
    }
    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`Час очікування відповіді Slave перевищив ${REQUEST_TIMEOUT_MS / 1000} с.`);
    }
    throw new Error(`Не вдалося отримати результат від Slave: ${error.message}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

function setConnection(online, nodeName = "") {
  const badge = byId("connectionBadge");
  badge.classList.toggle("online", online);
  badge.classList.toggle("offline", !online);
  badge.innerHTML = `<i class="dot"></i>${online ? `Slave на зв'язку${nodeName ? ` · ${escapeHtml(nodeName)}` : ""}` : "Slave недоступний"}`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function addLog(message, timestamp = Date.now()) {
  logEntries.push({ message, timestamp, sequence: sequence++ });
  renderLog();
}

function addServerEvents(events = []) {
  const labels = {
    request_received: "Slave: отримання запиту.",
    computation_started: "Slave: обчислення L2.",
    computation_finished: "Slave: завершення обчислення L2.",
    response_sending: "Slave: надсилання L2.",
    computation_failed: "Slave: помилка обчислення L2.",
  };
  events.forEach((event) => {
    const timestamp = Date.parse(event.timestamp);
    addLog(labels[event.event] || `Slave: ${event.message}`, Number.isNaN(timestamp) ? Date.now() : timestamp);
  });
}

function renderLog() {
  const list = byId("eventLog");
  if (!logEntries.length) {
    list.innerHTML = '<li class="log-empty">Події з\'являться після запуску кластера</li>';
    return;
  }
  const sorted = [...logEntries].sort((a, b) => a.timestamp - b.timestamp || a.sequence - b.sequence);
  list.replaceChildren(...sorted.map((entry) => {
    const item = document.createElement("li");
    const time = document.createElement("time");
    time.textContent = new Date(entry.timestamp).toLocaleTimeString("uk-UA", { hour12: false });
    const text = document.createElement("span");
    text.textContent = entry.message;
    item.append(time, text);
    return item;
  }));
}

function updateDownloads(results) {
  latestResults = results;
  byId("downloadTxt").disabled = false;
  byId("downloadJson").disabled = false;
}

function download(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

byId("downloadJson").addEventListener("click", () => {
  if (latestResults) download(JSON.stringify(latestResults, null, 2), "distributed-eigenvalues.json", "application/json");
});
byId("downloadTxt").addEventListener("click", () => {
  if (!latestResults) return;
  const { lab4, lab5, lab6 } = latestResults;
  const lines = ["Розподілені обчислення власних чисел матриць"];
  if (lab4) lines.push(`L1 (Host): ${lab4.largest_eigenvalue}`, `Власні числа L1: ${lab4.eigenvalues.join(", ")}`);
  if (lab5) lines.push(`L2 (${lab5.server_node}): ${lab5.largest_eigenvalue}`, `Власні числа L2: ${lab5.eigenvalues.join(", ")}`);
  if (lab6) lines.push(`L3: ${lab6.L3}`, `Формула: ${lab6.formula}`, `Час загалом: ${lab6.total_time_ms} мс`);
  download(lines.join("\n"), "distributed-eigenvalues.txt", "text/plain;charset=utf-8");
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((item) => {
      const active = item === tab;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".panel").forEach((panel) => {
      const active = panel.id === tab.dataset.tab;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
  });
});

byId("runLab4").addEventListener("click", async () => {
  const button = byId("runLab4");
  button.disabled = true;
  setStatus("lab4Status", "Обчислення у Web Worker…");
  try {
    const result = await runJacobi(MATRIX5);
    byId("lab4L1").textContent = formatNumber(result.largest_eigenvalue);
    byId("lab4Time").textContent = formatDuration(result.execution_time_ms);
    renderEigenvalues("lab4Eigenvalues", "lab4Count", result.eigenvalues);
    setStatus("lab4Status", "Локальне обчислення завершено", "success");
    updateDownloads({ ...(latestResults || {}), lab4: result });
  } catch (error) {
    setStatus("lab4Status", error.message, "error");
  } finally {
    button.disabled = false;
  }
});

byId("runLab5").addEventListener("click", async () => {
  const button = byId("runLab5");
  button.disabled = true;
  setStatus("lab5Status", "Запит і обчислення на Slave…");
  try {
    const result = await requestL2();
    renderEigenvalues("lab5Eigenvalues", "lab5Count", result.eigenvalues);
    byId("lab5L2").textContent = formatNumber(result.largest_eigenvalue);
    byId("lab5Time").textContent = formatDuration(result.execution_time_ms);
    byId("lab5Node").textContent = result.server_node;
    setConnection(true, result.server_node);
    setStatus("lab5Status", "Віддалене обчислення завершено", "success");
    updateDownloads({ ...(latestResults || {}), lab5: result });
  } catch (error) {
    setConnection(false);
    setStatus("lab5Status", error.message, "error");
  } finally {
    button.disabled = false;
  }
});

function setSemaphore(available, label = available ? "1 · сигнал доступний" : "0 · заблоковано") {
  byId("semaphoreBadge").innerHTML = `<i class="dot ${available ? "dot-blue" : ""}"></i> Семафор: ${label}`;
}

byId("runLab6").addEventListener("click", async () => {
  const button = byId("runLab6");
  button.disabled = true;
  const startedAt = performance.now();
  const semaphore = new BinarySemaphore(0);
  logEntries.splice(0, logEntries.length);
  sequence = 0;
  renderLog();
  ["clusterL1", "clusterL2", "clusterL3"].forEach((id) => { byId(id).textContent = "—"; });
  byId("formula").textContent = "Очікує результатів L1 та L2";
  byId("waitTime").textContent = "—";
  byId("totalTime").textContent = "—";
  byId("hostNode").className = "cluster-node host-node running";
  byId("slaveNode").className = "cluster-node slave-node running";
  byId("hostNodeState").textContent = "Обчислює L1";
  byId("slaveNodeState").textContent = "Запит надіслано";
  byId("localState").textContent = "Обчислює у Worker…";
  byId("remoteState").textContent = "Запит у дорозі…";
  byId("requestTrack").classList.add("request-active");
  byId("responseTrack").classList.remove("response-active");
  setSemaphore(false);
  setStatus("lab6Status", "Обчислення виконуються паралельно…");

  addLog("Host: запуск обчислення L1.");
  setStatus("lab6Status", "Обчислення виконуються паралельно…");
  byId("hostNodeState").textContent = "Обчислює L1";
  const localPromise = runJacobi(MATRIX5);

  addLog("Host: надсилання запиту до Slave.");
  const remotePromise = requestL2().then((result) => {
    addServerEvents(result.events);
    byId("requestTrack").classList.remove("request-active");
    byId("responseTrack").classList.add("response-active");
    byId("slaveNodeState").textContent = "L2 готове · відповідь надіслано";
    byId("remoteState").textContent = "Завершено";
    byId("clusterL2").textContent = formatNumber(result.largest_eigenvalue);
    byId("slaveNode").className = "cluster-node slave-node done";
    setConnection(true, result.server_node);
    addLog("Host: отримання результату.");
    const waitingHost = semaphore.waiters.length > 0;
    semaphore.release();
    setSemaphore(semaphore.value === 1, waitingHost ? "0 · сигнал передано Host" : "1 · сигнал доступний");
    addLog("Host: звільнення семафора.");
    return result;
  }).catch((error) => {
    byId("requestTrack").classList.remove("request-active");
    byId("slaveNodeState").textContent = "Помилка з'єднання";
    byId("remoteState").textContent = "Помилка";
    byId("slaveNode").className = "cluster-node slave-node";
    setConnection(false);
    semaphore.fail(error);
    throw error;
  });
  remotePromise.catch(() => {});

  try {
    const localResult = await localPromise;
    byId("clusterL1").textContent = formatNumber(localResult.largest_eigenvalue);
    byId("localState").textContent = "Завершено";
    byId("hostNodeState").textContent = "L1 готове";
    byId("hostNode").className = "cluster-node host-node done";
    addLog("Host: завершення обчислення L1.");

    addLog("Host: очікування результату через семафор.");
    setStatus("lab6Status", "Host очікує відповідь Slave через семафор…");
    const waitStartedAt = performance.now();
    await semaphore.acquire(REQUEST_TIMEOUT_MS + 1000);
    const semaphoreWaitMs = performance.now() - waitStartedAt;
    setSemaphore(false, "0 · сигнал отримано Host");
    byId("waitTime").textContent = formatDuration(semaphoreWaitMs);

    const remoteResult = await remotePromise;
    const l1 = localResult.largest_eigenvalue;
    const l2 = remoteResult.largest_eigenvalue;
    const { L3: l3, formula } = calculateL3(l1, l2);
    byId("clusterL3").textContent = formatNumber(l3);
    byId("formula").textContent = formula;
    const totalTimeMs = performance.now() - startedAt;
    byId("totalTime").textContent = formatDuration(totalTimeMs);
    addLog("Host: обчислення L3.");
    addLog("Обчислення завершено.");
    setStatus("lab6Status", "Розподілене обчислення завершено", "success");
    const results = {
      lab4: localResult,
      lab5: remoteResult,
      lab6: {
        L1: l1, L2: l2, L3: l3, formula,
        local_time_ms: localResult.execution_time_ms,
        server_time_ms: remoteResult.execution_time_ms,
        semaphore_wait_ms: semaphoreWaitMs,
        total_time_ms: totalTimeMs,
      },
    };
    updateDownloads(results);
    console.log("Результати розподіленого обчислення", results);
  } catch (error) {
    setStatus("lab6Status", error.message, "error");
    if (error.message.includes("Семафор") || error.message.includes("Slave")) {
      byId("remoteState").textContent = "Помилка";
    }
    console.error("Помилка розподіленого обчислення:", error);
    try { await remotePromise; } catch (_) { /* Помилка вже показана у статусі. */ }
  } finally {
    byId("requestTrack").classList.remove("request-active");
    button.disabled = false;
  }
});

byId("clearLog").addEventListener("click", () => {
  logEntries.splice(0, logEntries.length);
  renderLog();
});

renderMatrix("matrix5", MATRIX5);
renderMatrix("matrix10", MATRIX10);
setSemaphore(false);
fetch("/api/health")
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then((data) => setConnection(data.status === "ok", data.server_node))
  .catch(() => setConnection(false));
