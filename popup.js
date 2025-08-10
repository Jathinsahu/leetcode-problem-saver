document.addEventListener("DOMContentLoaded", () => {
  const apiBaseUrl = "http://localhost:3000";

  const saveButton = document.getElementById("saveProblem");
  const problemList = document.getElementById("problemList");
  const authSection = document.getElementById("authSection");
  const appSection = document.getElementById("appSection");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const loginBtn = document.getElementById("loginBtn");
  const registerBtn = document.getElementById("registerBtn");
  const signOutBtn = document.getElementById("signOut");
  const authError = document.getElementById("authError");

  function setVisible(element, visible) {
    if (visible) {
      element.classList.remove("hidden");
    } else {
      element.classList.add("hidden");
    }
  }

  function getToken(cb) {
    chrome.storage.local.get(["token"], (data) => cb(data.token || null));
  }

  function setToken(token, cb) {
    chrome.storage.local.set({ token }, cb);
  }

  function clearToken(cb) {
    chrome.storage.local.remove(["token"], cb);
  }

  async function authFetch(path, options = {}) {
    return new Promise((resolve, reject) => {
      getToken(async (token) => {
        try {
          const headers = Object.assign({}, options.headers || {}, {
            "Content-Type": "application/json",
          });
          if (token) headers["Authorization"] = `Bearer ${token}`;
          const res = await fetch(`${apiBaseUrl}${path}`, {
            ...options,
            headers,
          });
          resolve(res);
        } catch (e) {
          reject(e);
        }
      });
    });
  }

  function clearProblemsUI() {
    while (problemList.firstChild) problemList.removeChild(problemList.firstChild);
  }

  function addProblemToTable(problem) {
    const row = document.createElement("tr");

    const titleCell = document.createElement("td");
    const link = document.createElement("a");
    link.href = problem.url;
    link.target = "_blank";
    link.innerText = problem.title;
    titleCell.appendChild(link);
    row.appendChild(titleCell);

    const actionCell = document.createElement("td");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.addEventListener("change", async () => {
      if (checkbox.checked) {
        try {
          const res = await authFetch(`/problems?url=${encodeURIComponent(problem.url)}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Failed to delete");
          row.remove();
        } catch (e) {
          checkbox.checked = false;
          console.error(e);
        }
      }
    });
    actionCell.appendChild(checkbox);
    row.appendChild(actionCell);

    problemList.appendChild(row);
  }

  async function loadProblems() {
    clearProblemsUI();
    try {
      const res = await authFetch("/problems", { method: "GET" });
      if (res.status === 401) {
        setVisible(authSection, true);
        setVisible(appSection, false);
        return;
      }
      const data = await res.json();
      (data.problems || []).forEach(addProblemToTable);
    } catch (e) {
      console.error(e);
    }
  }

  async function saveCurrentProblem() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id },
          func: () => {
            const titleElement = document.querySelector('div[class*="title"]')
              || document.querySelector('.mr-2.text-label-1.dark\\:text-dark-label-1.text-lg.font-medium');
            const title = titleElement ? titleElement.innerText.trim() : "Unknown Problem";
            const url = window.location.href;
            return { title, url };
          },
        },
        async (result) => {
          try {
            if (result && result[0] && result[0].result) {
              const problem = result[0].result;
              const res = await authFetch("/problems", {
                method: "POST",
                body: JSON.stringify(problem),
              });
              if (!res.ok) throw new Error("Failed to save");
              const data = await res.json();
              addProblemToTable(data.problem || problem);
            }
          } catch (e) {
            console.error(e);
          }
        }
      );
    });
  }

  async function handleLoginOrRegister(path) {
    authError.textContent = "";
    const email = (emailInput.value || "").trim();
    const password = (passwordInput.value || "").trim();
    if (!email || !password) {
      authError.textContent = "Email and password required";
      return;
    }
    try {
      const res = await fetch(`${apiBaseUrl}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        authError.textContent = data.error || "Authentication failed";
        return;
      }
      const token = data.token;
      setToken(token, () => {
        setVisible(authSection, false);
        setVisible(appSection, true);
        loadProblems();
      });
    } catch (e) {
      authError.textContent = "Network error";
      console.error(e);
    }
  }

  // Event listeners
  saveButton.addEventListener("click", saveCurrentProblem);
  loginBtn.addEventListener("click", () => handleLoginOrRegister("/auth/login"));
  registerBtn.addEventListener("click", () => handleLoginOrRegister("/auth/register"));
  signOutBtn.addEventListener("click", () => {
    clearToken(() => {
      clearProblemsUI();
      setVisible(appSection, false);
      setVisible(authSection, true);
    });
  });

  // Init
  getToken((token) => {
    if (token) {
      setVisible(authSection, false);
      setVisible(appSection, true);
      loadProblems();
    } else {
      setVisible(authSection, true);
      setVisible(appSection, false);
    }
  });
});
