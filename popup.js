document.addEventListener("DOMContentLoaded", () => {
    const saveButton = document.getElementById("saveProblem");
    const problemList = document.getElementById("problemList");

    
    chrome.storage.local.get(["problems"], (data) => {
        if (data.problems) {
            data.problems.forEach(addProblemToTable);
        }
    });

    
    saveButton.addEventListener("click", () => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs[0];
            chrome.scripting.executeScript(
                {
                    target: { tabId: tab.id },
                    func: () => {
                        
                        const titleElement = document.querySelector('div[class*="title"]');
                        const title = titleElement ? titleElement.innerText.trim() : "Unknown Problem";
                        const url = window.location.href;
                        return { title, url };
                    }
                },
                (result) => {
                    if (result && result[0] && result[0].result) {
                        const problem = result[0].result;
                        chrome.storage.local.get({ problems: [] }, (data) => {
                            const problems = data.problems;
                            problems.push(problem);
                            chrome.storage.local.set({ problems }, () => {
                                addProblemToTable(problem);
                            });
                        });
                    }
                }
            );
        });
    });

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
        checkbox.addEventListener("change", () => {
            if (checkbox.checked) {
                chrome.storage.local.get({ problems: [] }, (data) => {
                    const updatedProblems = data.problems.filter(p => p.url !== problem.url);
                    chrome.storage.local.set({ problems: updatedProblems }, () => {
                        row.remove();
                    });
                });
            }
        });
        actionCell.appendChild(checkbox);
        row.appendChild(actionCell);

        problemList.appendChild(row);
    }
});
