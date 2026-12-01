
"use strict";

/* ==========================================
   NEXUS - SCRIPT COMPLETO
========================================== */

const $ = (selector) => document.querySelector(selector);

const STORAGE_KEY = "nexus_code_v5";
const PROJECTS_KEY = "nexus_projects_v5";

let editor = null;
let currentProject = null;

const languageMap = {
    html: "html",
    css: "css",
    javascript: "javascript",
    js: "javascript",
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

const starterCode = {
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu projeto</title>
</head>
<body>
    <h1>Olá, mundo!</h1>
    <p>Meu projeto no Nexus.</p>
</body>
</html>`,

    css: `body {
    font-family: Arial, sans-serif;
    background: #f5f5f5;
    color: #222;
}`,

    javascript: `function iniciar() {
    console.log("Olá, Nexus!");
}

iniciar();`,

    python: `def iniciar():
    print("Olá, Nexus!")

iniciar()`
};

/* ==========================================
   NAVEGAÇÃO CORRIGIDA
========================================== */

function showPage(pageId) {
    const target = document.getElementById(pageId);

    if (!target) {
        console.warn("Página não encontrada:", pageId);
        return;
    }

    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
        page.hidden = true;
    });

    target.classList.add("active");
    target.hidden = false;

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle(
            "active",
            link.dataset.page === pageId
        );
    });

    history.replaceState(null, "", "#" + pageId);

    if (editor) {
        setTimeout(() => editor.layout(), 100);
    }

    window.dispatchEvent(
        new CustomEvent("nexus:pagechange", {
            detail: { page: pageId }
        })
    );
}

function initializeNavigation() {
    document.addEventListener("click", event => {
        const link = event.target.closest(".nav-link");

        if (!link) return;

        const pageId = link.dataset.page;

        if (!pageId) return;

        event.preventDefault();
        showPage(pageId);
    });

    window.addEventListener("popstate", () => {
        const pageId = location.hash.slice(1);

        if (pageId) showPage(pageId);
    });

    const hashPage = location.hash.slice(1);

    if (hashPage && document.getElementById(hashPage)) {
        showPage(hashPage);
        return;
    }

    const firstLink = $(".nav-link[data-page]");

    if (firstLink) {
        showPage(firstLink.dataset.page);
        return;
    }

    const firstPage = $(".page");

    if (firstPage) {
        showPage(firstPage.id);
    }
}

/* ==========================================
   STATUS
========================================== */

function setStatus(message) {
    const status = $("#editorStatus");

    if (status) {
        status.textContent = message;
    }
}

/* ==========================================
   EDITOR
========================================== */

function initializeEditor() {
    const container = $("#monacoEditor");

    if (!container) return;

    const language = $("#language")?.value || "html";

    const code =
        localStorage.getItem(STORAGE_KEY) ||
        starterCode[language] ||
        starterCode.html;

    container.style.width = "100%";
    container.style.height = "680px";
    container.style.minHeight = "500px";

    if (!window.require) {
        createFallbackEditor(container, code);
        setStatus("Editor básico ativado");
        return;
    }

    window.require.config({
        paths: {
            vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"
        }
    });

    window.require(
        ["vs/editor/editor.main"],
        function () {
            try {
                editor = monaco.editor.create(container, {
                    value: code,
                    language: languageMap[language] || "html",
                    theme: "vs-dark",
                    automaticLayout: true,
                    fontSize: 14,
                    minimap: { enabled: false },
                    wordWrap: "on",
                    scrollBeyondLastLine: false,
                    tabSize: 4,
                    insertSpaces: true,
                    lineNumbers: "on",
                    autoClosingBrackets: "always",
                    autoClosingQuotes: "always",
                    padding: {
                        top: 15,
                        bottom: 15
                    }
                });

                initializeAutoTags();

                editor.onDidChangeModelContent(() => {
                    setStatus("Alterações não salvas");
                });

                setStatus("Editor pronto");

            } catch (error) {
                console.error(error);
                createFallbackEditor(container, code);
                setStatus("Editor básico ativado");
            }
        }
    );
}

function createFallbackEditor(container, code) {
    container.innerHTML = "";

    const textarea = document.createElement("textarea");

    textarea.id = "nexusFallbackEditor";
    textarea.value = code;
    textarea.spellcheck = false;

    Object.assign(textarea.style, {
        width: "100%",
        height: "680px",
        minHeight: "500px",
        boxSizing: "border-box",
        resize: "vertical",
        background: "#10131b",
        color: "#eeeeee",
        border: "1px solid #303746",
        padding: "18px",
        fontFamily: "monospace",
        fontSize: "14px"
    });

    container.appendChild(textarea);

    textarea.addEventListener("input", () => {
        setStatus("Alterações não salvas");
    });
}

function getCode() {
    if (editor) return editor.getValue();

    return $("#nexusFallbackEditor")?.value || "";
}

function setCode(code) {
    if (editor) {
        editor.setValue(code);
        return;
    }

    const fallback = $("#nexusFallbackEditor");

    if (fallback) fallback.value = code;
}

/* ==========================================
   FECHAMENTO AUTOMÁTICO DE TAGS
========================================== */

function initializeAutoTags() {
    if (!editor) return;

    editor.onDidType(character => {
        if (character !== ">") return;

        if (($("#language")?.value || "html") !== "html") {
            return;
        }

        const model = editor.getModel();
        const position = editor.getPosition();

        if (!model || !position) return;

        const line = model.getLineContent(position.lineNumber);
        const before = line.slice(0, position.column - 1);
        const after = line.slice(position.column - 1);

        const match = before.match(
            /<([a-zA-Z][a-zA-Z0-9-]*)\s*[^<>]*$/
        );

        if (!match) return;

        const tag = match[1];

        const voidTags = [
            "area", "base", "br", "col", "embed",
            "hr", "img", "input", "link", "meta",
            "param", "source", "track", "wbr"
        ];

        if (voidTags.includes(tag.toLowerCase())) return;
        if (/^\s*\/>/.test(after)) return;

        if (
            new RegExp("^\\s*</" + tag + "\\s*>", "i")
                .test(after)
        ) {
            return;
        }

        editor.executeEdits("nexus-auto-tag", [{
            range: new monaco.Range(
                position.lineNumber,
                position.column,
                position.lineNumber,
                position.column
            ),
            text: `</${tag}>`
        }]);

        editor.setPosition(position);
        editor.focus();
    });
}

/* ==========================================
   TROCAR LINGUAGEM
========================================== */

function changeLanguage() {
    const language = $("#language")?.value || "html";

    if (editor && window.monaco) {
        const model = editor.getModel();

        if (model) {
            monaco.editor.setModelLanguage(
                model,
                languageMap[language] || "plaintext"
            );
        }
    }

    setStatus("Linguagem: " + language);
}

$("#language")?.addEventListener("change", changeLanguage);

/* ==========================================
   SALVAR CÓDIGO
========================================== */

function saveCode() {
    const code = getCode();

    localStorage.setItem(STORAGE_KEY, code);

    if (currentProject) {
        const projects = getProjects();
        const project = projects.find(p => p.id === currentProject);

        if (project) {
            project.code = code;
            project.language = $("#language")?.value || "html";
            saveProjects(projects);
        }
    }

    setStatus("Código salvo neste navegador");
}

$("#saveCode")?.addEventListener("click", saveCode);

/* ==========================================
   DOWNLOAD
========================================== */

function downloadFile(filename, content, type = "text/plain") {
    const blob = new Blob([content], {
        type: type + ";charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("#downloadCode")?.addEventListener("click", () => {
    const filename =
        $("#fileName")?.value.trim() || "projeto.html";

    downloadFile(filename, getCode());

    setStatus("Download iniciado");
});

/* ==========================================
   PRÉ-VISUALIZAÇÃO
========================================== */

function runPreview() {
    const preview = $("#preview");

    if (!preview) return;

    const language = $("#language")?.value || "html";

    if (language !== "html") {
        preview.srcdoc = `
            <!DOCTYPE html>
            <html>
            <body style="font-family:Arial;padding:20px">
                <h3>Pré-visualização HTML</h3>
                <p>A pré-visualização executa arquivos HTML.</p>
            </body>
            </html>
        `;
        return;
    }

    preview.srcdoc = getCode();
    setStatus("Pré-visualização atualizada");
}

$("#runCode")?.addEventListener("click", runPreview);
$("#refreshPreview")?.addEventListener("click", runPreview);

/* ==========================================
   QR CODE
========================================== */

function loadQRCode() {
    return new Promise((resolve, reject) => {
        if (window.QRCode) {
            resolve();
            return;
        }

        const script = document.createElement("script");

        script.src =
            "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

        script.onload = resolve;
        script.onerror = reject;

        document.head.appendChild(script);
    });
}

async function generateQR() {
    const input = $("#qrText");
    const result = $("#qrResult");

    if (!input || !result) return;

    const value = input.value.trim();

    if (!value) {
        result.textContent = "Digite um texto ou endereço.";
        return;
    }

    result.innerHTML = "";

    try {
        await loadQRCode();

        new QRCode(result, {
            text: value,
            width: 220,
            height: 220,
            correctLevel: QRCode.CorrectLevel.H
        });
    } catch (error) {
        console.error(error);
        result.textContent = "Erro ao carregar o gerador de QR Code.";
    }
}

$("#generateQR")?.addEventListener("click", generateQR);

/* ==========================================
   GERADOR DE SENHAS
========================================== */

function secureRandomIndex(max) {
    const random = new Uint32Array(1);
    const limit = Math.floor(4294967296 / max) * max;

    do {
        crypto.getRandomValues(random);
    } while (random[0] >= limit);

    return random[0] % max;
}

function generatePassword() {
    const output = $("#passwordResult");

    if (!output) return;

    if (!window.crypto?.getRandomValues) {
        output.textContent = "Geração segura indisponível.";
        return;
    }

    const length = Number($("#passwordLength")?.value || 16);

    if (!Number.isInteger(length) || length < 4 || length > 128) {
        output.textContent = "Use um tamanho entre 4 e 128.";
        return;
    }

    const groups = [
        "abcdefghijklmnopqrstuvwxyz"
    ];

    if ($("#includeUpper")?.checked) {
        groups.push("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    }

    if ($("#includeNumbers")?.checked) {
        groups.push("0123456789");
    }

    if ($("#includeSymbols")?.checked) {
        groups.push("!@#$%&*()-_=+[]{};:,.?");
    }

    if (length < groups.length) {
        output.textContent = "Aumente o tamanho da senha.";
        return;
    }

    const allCharacters = groups.join("");
    const result = [];

    groups.forEach(group => {
        result.push(group[secureRandomIndex(group.length)]);
    });

    while (result.length < length) {
        result.push(
            allCharacters[secureRandomIndex(allCharacters.length)]
        );
    }

    for (let i = result.length - 1; i > 0; i--) {
        const j = secureRandomIndex(i + 1);
        [result[i], result[j]] = [result[j], result[i]];
    }

    const password = result.join("");

    if ("value" in output) {
        output.value = password;
    } else {
        output.textContent = password;
    }
}

$("#generatePassword")?.addEventListener("click", generatePassword);

$("#copyPassword")?.addEventListener("click", async () => {
    const output = $("#passwordResult");

    if (!output) return;

    const password =
        "value" in output ? output.value : output.textContent;

    if (!password || password.includes("Aumente") ||
        password.includes("Use um tamanho") ||
        password.includes("indisponível")) {
        return;
    }

    try {
        await navigator.clipboard.writeText(password);

        const button = $("#copyPassword");

        if (button) {
            const oldText = button.textContent;
            button.textContent = "Copiado!";

            setTimeout(() => {
                button.textContent = oldText;
            }, 1500);
        }
    } catch {
        setStatus("Não foi possível copiar automaticamente.");
    }
});

/* ==========================================
   CONVERSOR DE IMAGENS
========================================== */

function convertImage() {
    const file = $("#imageInput")?.files?.[0];
    const format = $("#imageFormat")?.value;
    const result = $("#imageResult");

    if (!result) return;

    if (!file) {
        result.textContent = "Selecione uma imagem.";
        return;
    }

    if (!file.type.startsWith("image/")) {
        result.textContent = "Arquivo inválido.";
        return;
    }

    const formats = {
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp"
    };

    if (!formats[format]) {
        result.textContent = "Formato inválido.";
        return;
    }

    const imageURL = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
        const canvas = document.createElement("canvas");

        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;

        const context = canvas.getContext("2d");

        if (!context) {
            URL.revokeObjectURL(imageURL);
            result.textContent = "Não foi possível converter.";
            return;
        }

        context.drawImage(image, 0, 0);

        canvas.toBlob(blob => {
            URL.revokeObjectURL(imageURL);

            if (!blob) {
                result.textContent = "Falha na conversão.";
                return;
            }

            const convertedURL = URL.createObjectURL(blob);

            result.innerHTML = "";

            const link = document.createElement("a");
            link.href = convertedURL;
            link.download = "imagem-convertida." + formats[format];
            link.textContent = "Baixar imagem convertida";

            const preview = document.createElement("img");
            preview.src = convertedURL;
            preview.alt = "Imagem convertida";

            Object.assign(preview.style, {
                display: "block",
                maxWidth: "100%",
                maxHeight: "260px",
                marginTop: "15px"
            });

            result.append(link, preview);
        }, format, format === "image/jpeg" ? 0.92 : undefined);
    };

    image.onerror = () => {
        URL.revokeObjectURL(imageURL);
        result.textContent = "Não foi possível abrir a imagem.";
    };

    image.src = imageURL;
}

$("#convertImage")?.addEventListener("click", convertImage);

/* ==========================================
   PROJETOS
========================================== */

function getProjects() {
    try {
        return JSON.parse(
            localStorage.getItem(PROJECTS_KEY) || "[]"
        );
    } catch {
        return [];
    }
}

function saveProjects(projects) {
    localStorage.setItem(
        PROJECTS_KEY,
        JSON.stringify(projects)
    );
}

function renderProjects() {
    const list = $("#projectList");

    if (!list) return;

    list.innerHTML = "";

    const projects = getProjects();

    if (!projects.length) {
        list.textContent = "Nenhum projeto criado.";
        return;
    }

    projects.forEach(project => {
        const item = document.createElement("div");
        const name = document.createElement("span");
        const open = document.createElement("button");
        const remove = document.createElement("button");

        item.className = "project-item";

        name.textContent = project.name;
        open.textContent = "Abrir";
        remove.textContent = "Excluir";

        open.type = "button";
        remove.type = "button";

        open.addEventListener("click", () => {
            openProject(project.id);
        });

        remove.addEventListener("click", () => {
            if (!confirm("Deseja excluir este projeto?")) return;

            saveProjects(
                getProjects().filter(p => p.id !== project.id)
            );

            renderProjects();
        });

        item.append(name, open, remove);
        list.appendChild(item);
    });
}

function createProject() {
    const name = prompt("Nome do projeto:");

    if (!name?.trim()) return;

    const projects = getProjects();

    const project = {
        id: Date.now().toString(),
        name: name.trim(),
        code: starterCode.html,
        language: "html"
    };

    projects.push(project);

    saveProjects(projects);
    renderProjects();
    openProject(project.id);
}

function openProject(id) {
    const project = getProjects().find(p => p.id === id);

    if (!project) return;

    currentProject = project.id;

    setCode(project.code);

    const language = $("#language");

    if (language) {
        language.value = project.language;
        changeLanguage();
    }

    const filename = $("#fileName");

    if (filename) {
        filename.value = project.name + ".html";
    }

    showPage("editor");
}

$("#newProject")?.addEventListener("click", createProject);

/* ==========================================
   INICIALIZAÇÃO
========================================== */

function initializeNexus() {
    initializeNavigation();
    initializeEditor();
    renderProjects();
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeNexus,
        { once: true }
    );
} else {
    initializeNexus();
}
