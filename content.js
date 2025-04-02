function extractProblemDetails() {
    const titleElement = document.querySelector('.mr-2.text-label-1.dark\:text-dark-label-1.text-lg.font-medium');
    const title = titleElement ? titleElement.innerText : "Unknown Problem";
    const url = window.location.href;
    return { title, url };
}