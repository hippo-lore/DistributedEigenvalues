"use strict";

function jacobiEigenvalues(matrix, tolerance = 1e-12, maxIterations = 10000) {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new TypeError("Матриця має бути непорожнім масивом.");
  }
  const n = matrix.length;
  const a = matrix.map((row) => {
    if (!Array.isArray(row) || row.length !== n) {
      throw new TypeError("Матриця має бути квадратною.");
    }
    if (row.some((value) => !Number.isFinite(value))) {
      throw new TypeError("Елементи матриці мають бути скінченними числами.");
    }
    return row.map(Number);
  });

  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (Math.abs(a[i][j] - a[j][i]) > tolerance * 10) {
        throw new TypeError("Метод Якобі потребує симетричну матрицю.");
      }
    }
  }

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    let p = 0;
    let q = 0;
    let maxOffDiagonal = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const magnitude = Math.abs(a[i][j]);
        if (magnitude > maxOffDiagonal) {
          maxOffDiagonal = magnitude;
          p = i;
          q = j;
        }
      }
    }
    if (maxOffDiagonal <= tolerance) {
      return a.map((row, i) => row[i]).sort((x, y) => x - y);
    }

    const apq = a[p][q];
    const tau = (a[q][q] - a[p][p]) / (2 * apq);
    const t = tau === 0
      ? 1
      : Math.sign(tau) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;
    const app = a[p][p];
    const aqq = a[q][q];

    for (let k = 0; k < n; k += 1) {
      if (k === p || k === q) continue;
      const akp = a[k][p];
      const akq = a[k][q];
      a[k][p] = a[p][k] = c * akp - s * akq;
      a[k][q] = a[q][k] = s * akp + c * akq;
    }
    a[p][p] = app - t * apq;
    a[q][q] = aqq + t * apq;
    a[p][q] = a[q][p] = 0;
  }
  throw new Error("Метод Якобі не збігся за допустиму кількість ітерацій.");
}

if (typeof self !== "undefined" && typeof self.postMessage === "function") {
  self.onmessage = ({ data }) => {
    const started = performance.now();
    try {
      const eigenvalues = jacobiEigenvalues(data.matrix);
      self.postMessage({
        status: "success",
        eigenvalues,
        largest_eigenvalue: eigenvalues[eigenvalues.length - 1],
        execution_time_ms: performance.now() - started,
      });
    } catch (error) {
      self.postMessage({ status: "error", error: error.message });
    }
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { jacobiEigenvalues };
}
