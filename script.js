
"use strict";

/* ==========================================
   NEXUS — SCRIPT PRINCIPAL
   Navegação, Monaco, projetos e ferramentas
   ========================================== */

const NEXUS = {
    storage: {
        draft: "nexus_editor_draft_v1",
        projects: "nexus_projects_v1"
    },

    editor: null,
    fallback: null,
    currentProjectId: null,
    currentLanguage: "html",
    qrLibraryPromise: null,
    imageUrl: null
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

/* ==========================================
   UTILITÁRIOS
   ========================================== */

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function setStatus(message) {
    const status = $("#editorStatus");
    if (status) status.textContent = message;
}

function getEditorValue() {
    if (NEXUS.editor) {
        return NEXUS.editor.getValue();
    }

    if (NEXUS.fallback) {
        return NEXUS.fallback.value;
    }

    return "";
}

function setEditorValue(value) {
    if (NEXUS.editor) {
        NEXUS.editor.setValue(value);
    } else if (NEXUS.fallback) {
        NEXUS.fallback.value = value;
    }
}

function getExtension(language) {
    const extensions = {
        html: "html",
        css: "css",
        javascript: "js",
        python: "py",
        php: "php",
        c: "c",
        cpp: "cpp",
        csharp: "cs",
        java: "java",
        typescript: "ts",
        sql: "sql",
        ruby: "rb",
        go: "go",
        rust: "rs",
        lua: "lua"
    };

    return extensions[language] || "txt";
}

function getFileName() {
    return `index.${getExtension(NEXUS.currentLanguage)}`;
}

function downloadFile(content, filename, type = "text/plain") {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ==========================================
   NAVEGAÇÃO
   ========================================== */

const pageNames = {
    inicio: "Visão geral",
    editor: "Editor de código",
    sites: "Criador de sites",
    projetos: "Projetos",
    qrcode: "QR Code",
    senhas: "Gerador de senhas",
    imagens: "Conversor de imagens"
};

function showPage(pageId, updateHistory = true) {
    const target = document.getElementById(pageId);

    if (!target || !target.classList.contains("page")) {
        return;
    }

    $$(".page").forEach(page => {
        page.classList.toggle("active", page.id === pageId);
    });

    $$("[data-page]").forEach(link => {
        const active = link.dataset.page === pageId;

        link.classList.toggle("active", active);

        if (active) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });

    const breadcrumb = $("#breadcrumb");

    if (breadcrumb) {
        breadcrumb.textContent = pageNames[pageId] || pageId;
    }

    if (updateHistory && location.hash !== `#${pageId}`) {
        history.pushState({ page: pageId }, "", `#${pageId}`);
    }

    if (pageId === "editor") {
        requestAnimationFrame(() => {
            if (NEXUS.editor) {
                NEXUS.editor.layout();
            }
        });
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

function initializeNavigation() {
    document.addEventListener("click", event => {
        const link = event.target.closest('a[href^="#"]');

        if (!link) return;

        const pageId = link.getAttribute("href").slice(1);

        if (!document.getElementById(pageId)?.classList.contains("page")) {
            return;
        }

        event.preventDefault();
        showPage(pageId);
    });

    window.addEventListener("popstate", () => {
        const pageId = location.hash.slice(1);
        showPage(
            document.getElementById(pageId)?.classList.contains("page")
                ? pageId
                : "inicio",
            false
        );
    });

    const initialPage = location.hash.slice(1);

    showPage(
        document.getElementById(initialPage)?.classList.contains("page")
            ? initialPage
            : "inicio",
        false
    );
}

/* ==========================================
   EDITOR — MONACO
   ========================================== */

const starterCode = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu projeto</title>
</head>
<body>

    <h1>Olá, Nexus!</h1>
    <p>Meu primeiro projeto está funcionando.</p>

</body>
</html>`;

const monacoLanguages = {
    html: "html",
    css: "css",
    javascript: "javascript",
    python: "python",
    php: "php",
    c: "c",
    cpp: "cpp",
    csharp: "csharp",
    java: "java",
    typescript: "typescript",
    sql: "sql",
    ruby: "ruby",
    go: "go",
    rust: "rust",
    lua: "lua"
};

function updateFileName() {
    const fileName = $("#fileName");

    if (fileName) {
        fileName.textContent = getFileName();
    }
}

function loadSavedDraft() {
    try {
        return localStorage.getItem(NEXUS.storage.draft);
    } catch {
        return null;
    }
}

function saveDraft() {
    try {
        localStorage.setItem(NEXUS.storage.draft, getEditorValue());
        return true;
    } catch (error) {
        console.error("Erro ao salvar o rascunho:", error);
        return false;
    }
}

function createFallbackEditor(message) {
    const container = $("#monacoEditor");

    if (!container) return;

    container.innerHTML = "";

    const textarea = document.createElement("textarea");

    textarea.id = "nexusFallbackEditor";
    textarea.spellcheck = false;
    textarea.setAttribute("aria-label", "Editor de código");

    textarea.value = loadSavedDraft() ?? starterCode;

    textarea.addEventListener("input", () => {
        saveDraft();
        setStatus("Alterações realizadas");
    });

    container.appendChild(textarea);

    NEXUS.fallback = textarea;

    setStatus(message || "Editor alternativo disponível");
}

function closeHTMLTag(editor, monaco) {
    if (NEXUS.currentLanguage !== "html") return;

    const position = editor.getPosition();
    const model = editor.getModel();

    if (!position || !model) return;

    const line = model.getLineContent(position.lineNumber);
    const beforeCursor = line.substring(0, position.column - 1);

    const match = beforeCursor.match(/<([a-zA-Z][\w:-]*)(?:\s[^<>]*)?>$/);

    if (!match) return;

    const tagName = match[1].toLowerCase();

    const voidTags = [
        "area", "base", "br", "col", "embed",
        "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"
    ];

    if (voidTags.includes(tagName)) return;

    if (beforeCursor.endsWith("/>")) return;

    const afterCursor = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: position.column,
        endLineNumber: position.lineNumber,
        endColumn: model.getLineMaxColumn(position.lineNumber)
    });

    if (afterCursor.startsWith(`</${tagName}>`)) return;

    const closingTag = `</${tagName}>`;

    editor.executeEdits("nexus-auto-close", [{
        range: new monaco.Range(
            position.lineNumber,
            position.column,
            position.lineNumber,
            position.column
        ),
        text: closingTag
    }]);

    editor.setPosition(position);
}

function initializeMonaco() {
    const container = $("#monacoEditor");

    if (!container) return;

    const savedCode = loadSavedDraft();
    const initialCode = savedCode !== null ? savedCode : starterCode;

    if (
        typeof window.require !== "function" ||
        !window.require.config
    ) {
        createFallbackEditor(
            "Monaco indisponível. Editor alternativo carregado."
        );
        return;
    }

    try {
        window.require.config({
            paths: {
                vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"
            }
        });

        window.require(
            ["vs/editor/editor.main"],
            function () {
                try {
                    NEXUS.editor = monaco.editor.create(container, {
                        value: initialCode,
                        language: "html",
                        theme: "vs-dark",
                        automaticLayout: true,
                        minimap: {
                            enabled: true
                        },
                        fontSize: 14,
                        fontFamily: "Consolas, 'Courier New', monospace",
                        lineNumbers: "on",
                        roundedSelection: false,
                        scrollBeyondLastLine: false,
                        tabSize: 4,
                        wordWrap: "on",
                        padding: {
                            top: 15,
                            bottom: 15
                        },
                        suggestOnTriggerCharacters: true,
                        quickSuggestions: true,
                        autoClosingBrackets: "always",
                        autoClosingQuotes: "always",
                        formatOnPaste: true,
                        formatOnType: true
                    });

                    NEXUS.editor.onDidChangeModelContent(() => {
                        saveDraft();
                        setStatus("Alterações não salvas");
                    });

                    NEXUS.editor.onDidType(character => {
                        if (character === ">") {
                            closeHTMLTag(NEXUS.editor, monaco);
                        }
                    });

                    NEXUS.editor.focus();
                    updateFileName();
                    setStatus("Editor carregado");

                    requestAnimationFrame(() => {
                        NEXUS.editor.layout();
                    });

                } catch (error) {
                    console.error("Erro ao iniciar Monaco:", error);

                    NEXUS.editor = null;

                    createFallbackEditor(
                        "Monaco falhou. Editor alternativo carregado."
                    );
                }
            },
            function (error) {
                console.error("Erro ao carregar Monaco:", error);

                createFallbackEditor(
                    "Não foi possível carregar Monaco. Editor alternativo disponível."
                );
            }
        );

    } catch (error) {
        console.error("Erro no carregamento do editor:", error);

        createFallbackEditor(
            "Editor alternativo disponível."
        );
    }
}

function changeLanguage(language) {
    if (!monacoLanguages[language]) return;

    NEXUS.currentLanguage = language;

    updateFileName();

    if (NEXUS.editor && window.monaco) {
        monaco.editor.setModelLanguage(
            NEXUS.editor.getModel(),
            monacoLanguages[language]
        );
    }

    setStatus(`Linguagem selecionada: ${language}`);
}

function initializeEditorControls() {
    const languageSelect = $("#language");

    if (languageSelect) {
        languageSelect.addEventListener("change", () => {
            changeLanguage(languageSelect.value);
        });
    }

    $("#saveCode")?.addEventListener("click", () => {
        if (!saveDraft()) {
            alert("Não foi possível salvar. Verifique o armazenamento do navegador.");
            return;
        }

        if (NEXUS.currentProjectId) {
            updateCurrentProject();
        }

        setStatus("Código salvo no navegador");
        alert("Código salvo com sucesso no armazenamento deste navegador.");
    });

    $("#downloadCode")?.addEventListener("click", () => {
        downloadFile(
            getEditorValue(),
            getFileName(),
            "text/plain;charset=utf-8"
        );

        setStatus("Download iniciado");
    });

    $("#runCode")?.addEventListener("click", runPreview);

    $("#refreshPreview")?.addEventListener("click", runPreview);
}

/* ==========================================
   PRÉ-VISUALIZAÇÃO
   ========================================== */

function runPreview() {
    const preview = $("#preview");

    if (!preview) return;

    const code = getEditorValue();
    let html = "";

    if (NEXUS.currentLanguage === "html") {
        html = code;

    } else if (NEXUS.currentLanguage === "css") {
        html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>${code.replace(/<\/style/gi, "<\\/style")}</style>
</head>
<body>
<h1>Pré-visualização CSS</h1>
<p>Seu CSS está sendo aplicado nesta página.</p>
</body>
</html>`;

    } else if (NEXUS.currentLanguage === "javascript") {
        html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Pré-visualização JavaScript</title>
</head>
<body>
<div id="app"></div>
<script>
try {
${code.replace(/<\/script/gi, "<\\/script")}
} catch (error) {
document.body.innerHTML +=
'<pre style="color:red;white-space:pre-wrap"></pre>';
document.querySelector('pre').textContent = error;
}
<\/script>
</body>
</html>`;

    } else {
        alert(
            "A pré-visualização do navegador executa HTML, CSS e JavaScript. " +
            "Esta linguagem pode ser editada e baixada, mas precisa de um ambiente próprio para execução."
        );
        return;
    }

    preview.srcdoc = html;
    setStatus("Pré-visualização atualizada");
}

/* ==========================================
   GERADOR DE QR CODE
   ========================================== */

function loadQRCodeLibrary() {
    if (window.QRCode) {
        return Promise.resolve();
    }

    if (NEXUS.qrLibraryPromise) {
        return NEXUS.qrLibraryPromise;
    }

    NEXUS.qrLibraryPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");

        script.src =
            "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

        script.onload = () => {
            if (window.QRCode) {
                resolve();
            } else {
                reject(new Error("Biblioteca QR Code indisponível."));
            }
        };

        script.onerror = () => {
            NEXUS.qrLibraryPromise = null;
            reject(new Error("Não foi possível carregar a biblioteca QR Code."));
        };

        document.head.appendChild(script);
    });

    return NEXUS.qrLibraryPromise;
}

function initializeQRCode() {
    const button = $("#generateQR");
    const input = $("#qrText");
    const result = $("#qrResult");

    if (!button || !input || !result) return;

    button.addEventListener("click", async () => {
        const value = input.value.trim();

        if (!value) {
            alert("Digite um link ou texto para gerar o QR Code.");
            input.focus();
            return;
        }

        button.disabled = true;
        button.textContent = "Gerando...";

        try {
            await loadQRCodeLibrary();

            result.innerHTML = "";

            const qrContainer = document.createElement("div");

            result.appendChild(qrContainer);

            new QRCode(qrContainer, {
                text: value,
                width: 220,
                height: 220,
                colorDark: "#111111",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.H
            });

            const downloadButton = document.createElement("button");

            downloadButton.className = "secondary-button";
            downloadButton.textContent = "Baixar QR Code";

            downloadButton.addEventListener("click", () => {
                const image = qrContainer.querySelector("img");
                const canvas = qrContainer.querySelector("canvas");

                if (image?.src) {
                    downloadFileFromURL(image.src, "nexus-qrcode.png");
                } else if (canvas) {
                    const link = document.createElement("a");
                    link.download = "nexus-qrcode.png";
                    link.href = canvas.toDataURL("image/png");
                    link.click();
                }
            });

            result.appendChild(downloadButton);

        } catch (error) {
            console.error(error);
            result.textContent =
                "Não foi possível gerar o QR Code. Verifique sua conexão e tente novamente.";
        } finally {
            button.disabled = false;
            button.textContent = "Gerar QR Code";
        }
    });
}

function downloadFileFromURL(url, filename) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();
}

/* ==========================================
   GERADOR DE SENHAS
   ========================================== */

function secureRandomInt(max) {
    if (!window.crypto?.getRandomValues) {
        throw new Error("Este navegador não oferece geração segura de números aleatórios.");
    }

    const limit = Math.floor(256 / max) * max;
    const random = new Uint8Array(1);

    do {
        crypto.getRandomValues(random);
    } while (random[0] >= limit);

    return random[0] % max;
}

function shuffleSecure(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = secureRandomInt(i + 1);
        [array[i], array[j]] = [array[j], array[i]];
    }

    return array;
}

function generateSecurePassword(length, includeUpper, includeNumbers, includeSymbols) {
    const groups = [
        "abcdefghijklmnopqrstuvwxyz"
    ];

    if (includeUpper) {
        groups.push("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    }

    if (includeNumbers) {
        groups.push("0123456789");
    }

    if (includeSymbols) {
        groups.push("!@#$%&*_-+=?.,:;[]{}");
    }

    if (length < groups.length) {
        throw new Error(
            `Escolha pelo menos ${groups.length} caracteres para incluir todas as opções selecionadas.`
        );
    }

    const allCharacters = groups.join("");
    const password = [];

    groups.forEach(group => {
        password.push(group[secureRandomInt(group.length)]);
    });

    while (password.length < length) {
        password.push(
            allCharacters[secureRandomInt(allCharacters.length)]
        );
    }

    return shuffleSecure(password).join("");
}

function initializePasswordGenerator() {
    const button = $("#generatePassword");
    const copyButton = $("#copyPassword");
    const result = $("#passwordResult");

    if (!button || !result) return;

    button.addEventListener("click", () => {
        const lengthInput = $("#passwordLength");
        const length = Number(lengthInput.value);

        if (!Number.isInteger(length) || length < 8 || length > 64) {
            alert("Escolha um comprimento entre 8 e 64 caracteres.");
            lengthInput.focus();
            return;
        }

        try {
            const password = generateSecurePassword(
                length,
                $("#includeUpper").checked,
                $("#includeNumbers").checked,
                $("#includeSymbols").checked
            );

            result.value = password;
            result.textContent = password;

        } catch (error) {
            alert(error.message);
        }
    });

    copyButton?.addEventListener("click", async () => {
        const password = result.value || result.textContent;

        if (!password) {
            alert("Gere uma senha antes de copiar.");
            return;
        }

        try {
            await navigator.clipboard.writeText(password);
            copyButton.textContent = "Copiado!";

            setTimeout(() => {
                copyButton.textContent = "Copiar";
            }, 1600);

        } catch {
            result.focus();
            result.select();

            const copied = document.execCommand("copy");

            alert(
                copied
                    ? "Senha copiada."
                    : "Não foi possível copiar automaticamente. Selecione e copie a senha."
            );
        }
    });
}

/* ==========================================
   CONVERSOR DE IMAGENS
   ========================================== */

function initializeImageConverter() {
    const input = $("#imageInput");
    const format = $("#imageFormat");
    const button = $("#convertImage");
    const result = $("#imageResult");

    if (!input || !format || !button || !result) return;

    button.addEventListener("click", async () => {
        const file = input.files?.[0];

        if (!file) {
            alert("Selecione uma imagem primeiro.");
            input.click();
            return;
        }

        if (!file.type.startsWith("image/")) {
            alert("O arquivo selecionado não parece ser uma imagem.");
            return;
        }

        button.disabled = true;
        button.textContent = "Convertendo...";

        try {
            const image = new Image();
            const sourceURL = URL.createObjectURL(file);

            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = reject;
                image.src = sourceURL;
            });

            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d");

            if (!context) {
                throw new Error("Não foi possível criar a área de conversão.");
            }

            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;

            if (format.value === "image/jpeg") {
                context.fillStyle = "#ffffff";
                context.fillRect(0, 0, canvas.width, canvas.height);
            }

            context.drawImage(image, 0, 0);

            URL.revokeObjectURL(sourceURL);

            const blob = await new Promise(resolve => {
                canvas.toBlob(resolve, format.value, 0.92);
            });

            if (!blob) {
                throw new Error("O navegador não conseguiu converter esta imagem.");
            }

            if (NEXUS.imageUrl) {
                URL.revokeObjectURL(NEXUS.imageUrl);
            }

            NEXUS.imageUrl = URL.createObjectURL(blob);

            const extension = {
                "image/png": "png",
                "image/jpeg": "jpg",
                "image/webp": "webp"
            }[format.value];

            result.innerHTML = "";

            const preview = document.createElement("img");
            preview.src = NEXUS.imageUrl;
            preview.alt = "Imagem convertida";

            const download = document.createElement("a");
            download.href = NEXUS.imageUrl;
            download.download = `nexus-convertida.${extension}`;
            download.className = "primary-button";
            download.textContent = "Baixar imagem";

            const info = document.createElement("span");
            info.textContent =
                `${canvas.width} × ${canvas.height} px — ${(blob.size / 1024).toFixed(1)} KB`;

            result.append(preview, download, info);

        } catch (error) {
            console.error(error);
            alert(error.message || "Erro ao converter a imagem.");
        } finally {
            button.disabled = false;
            button.textContent = "Converter imagem";
        }
    });
}

/* ==========================================
   GERENCIADOR DE PROJETOS
   ========================================== */

function getProjects() {
    try {
        const data = JSON.parse(
            localStorage.getItem(NEXUS.storage.projects) || "[]"
        );

        return Array.isArray(data) ? data : [];
    } catch {
        return [];
    }
}

function saveProjects(projects) {
    try {
        localStorage.setItem(
            NEXUS.storage.projects,
            JSON.stringify(projects)
        );

        return true;
    } catch (error) {
        console.error("Erro ao salvar projetos:", error);
        alert("Não foi possível salvar. O armazenamento do navegador pode estar cheio.");
        return false;
    }
}

function renderProjects() {
    const container = $("#projectList");

    if (!container) return;

    const projects = getProjects();

    if (projects.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div>▤</div>
                <h3>Nenhum projeto criado</h3>
                <p>Seus projetos aparecerão aqui.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = projects.map(project => `
        <article class="tool-card project-card">
            <div class="tool-card-top">
                <div class="tool-icon purple">▤</div>
                <span class="tool-arrow">NEXUS</span>
            </div>

            <h3>${escapeHTML(project.name)}</h3>

            <p>
                ${escapeHTML(project.language.toUpperCase())}
                · ${new Date(project.updatedAt).toLocaleDateString("pt-BR")}
            </p>

            <div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap">
                <button
                    class="primary-button small"
                    data-project-open="${escapeHTML(project.id)}"
                    type="button">
                    Abrir
                </button>

                <button
                    class="secondary-button small"
                    data-project-delete="${escapeHTML(project.id)}"
                    type="button">
                    Excluir
                </button>
            </div>
        </article>
    `).join("");
}

function updateCurrentProject() {
    if (!NEXUS.currentProjectId) return;

    const projects = getProjects();

    const project = projects.find(
        item => item.id === NEXUS.currentProjectId
    );

    if (!project) return;

    project.code = getEditorValue();
    project.language = NEXUS.currentLanguage;
    project.updatedAt = new Date().toISOString();

    saveProjects(projects);
    renderProjects();
}

function createProject() {
    const name = prompt("Digite o nome do projeto:");

    if (!name || !name.trim()) return;

    const project = {
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: name.trim(),
        language: NEXUS.currentLanguage,
        code: getEditorValue() || starterCode,
        updatedAt: new Date().toISOString()
    };

    const projects = getProjects();
    projects.unshift(project);

    if (!saveProjects(projects)) return;

    NEXUS.currentProjectId = project.id;

    renderProjects();
    showPage("projetos");

    alert("Projeto criado e salvo neste navegador.");
}

function openProject(id) {
    const project = getProjects().find(item => item.id === id);

    if (!project) return;

    NEXUS.currentProjectId = project.id;
    NEXUS.currentLanguage = project.language;

    const languageSelect = $("#language");

    if (languageSelect) {
        languageSelect.value = project.language;
    }

    if (NEXUS.editor && window.monaco) {
        monaco.editor.setModelLanguage(
            NEXUS.editor.getModel(),
            monacoLanguages[project.language] || "html"
        );
    }

    setEditorValue(project.code || "");
    saveDraft();
    updateFileName();

    showPage("editor");
    setStatus(`Projeto aberto: ${project.name}`);
}

function deleteProject(id) {
    const project = getProjects().find(item => item.id === id);

    if (!project) return;

    if (!confirm(`Deseja realmente excluir "${project.name}"?`)) {
        return;
    }

    const projects = getProjects().filter(item => item.id !== id);

    if (!saveProjects(projects)) return;

    if (NEXUS.currentProjectId === id) {
        NEXUS.currentProjectId = null;
    }

    renderProjects();
}

function initializeProjects() {
    $("#newProject")?.addEventListener("click", createProject);

    $("#projectList")?.addEventListener("click", event => {
        const openButton = event.target.closest("[data-project-open]");
        const deleteButton = event.target.closest("[data-project-delete]");

        if (openButton) {
            openProject(openButton.dataset.projectOpen);
        }

        if (deleteButton) {
            deleteProject(deleteButton.dataset.projectDelete);
        }
    });

    renderProjects();
}

/* ==========================================
   INICIALIZAÇÃO
   ========================================== */

document.addEventListener("DOMContentLoaded", () => {
    initializeNavigation();
    initializeEditorControls();
    initializeQRCode();
    initializePasswordGenerator();
    initializeImageConverter();
    initializeProjects();

    updateFileName();

    initializeMonaco();

    console.log("Nexus Platform inicializada.");
});
