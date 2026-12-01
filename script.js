
"use strict";

/* =========================================
   CONFIGURAÇÕES GERAIS
========================================= */

const STORAGE_KEY = "nexus_projeto_v4";
const PROJECTS_KEY = "nexus_projetos_v4";

const $ = (selector) => document.querySelector(selector);

let editor = null;
let editorReady = false;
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
    <p>Meu primeiro projeto no Nexus.</p>

</body>
</html>`,
    css: `/* Meu CSS */

body {
    font-family: Arial, sans-serif;
    background: #f5f5f5;
    color: #222;
}`,
    javascript: `// Meu JavaScript

function iniciar() {
    console.log("Olá, Nexus!");
}

iniciar();`,
    python: `# Meu Python

def iniciar():
    print("Olá, Nexus!")

iniciar()`
};

/* =========================================
   NAVEGAÇÃO
========================================= */

function initializeNavigation() {
    const links = document.querySelectorAll(".nav-link");
    const pages = document.querySelectorAll(".page");

    links.forEach((link) => {
        link.addEventListener("click", () => {
            const pageName = link.dataset.page;

            links.forEach((item) => {
                item.classList.remove("active");
            });

            pages.forEach((page) => {
                page.classList.remove("active");
            });

            link.classList.add("active");

            const selectedPage = document.getElementById(pageName);

            if (selectedPage) {
                selectedPage.classList.add("active");
            }

            if (pageName === "editor" && editor) {
                setTimeout(() => editor.layout(), 100);
            }
        });
    });
}

/* =========================================
   EDITOR MONACO
========================================= */

function initializeMonaco() {
    const container = $("#monacoEditor");

    if (!container) {
        console.error("Container #monacoEditor não encontrado.");
        return;
    }

    container.style.width = "100%";
    container.style.height = "680px";
    container.style.minHeight = "500px";

    const savedCode = localStorage.getItem(STORAGE_KEY);

    const languageSelect = $("#language");
    const initialLanguage = languageSelect?.value || "html";

    const initialCode =
        savedCode ||
        starterCode[initialLanguage] ||
        starterCode.html;

    if (typeof window.require === "undefined") {
        showEditorFallback(container, initialCode);
        updateEditorStatus("Editor avançado indisponível");
        return;
    }

    window.require.config({
        paths: {
            vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"
        }
    });

    window.require(["vs/editor/editor.main"], () => {
        try {
            editor = monaco.editor.create(container, {
                value: initialCode,
                language: languageMap[initialLanguage] || "html",
                theme: "vs-dark",
                automaticLayout: true,
                fontSize: 14,
                minimap: {
                    enabled: false
                },
                wordWrap: "on",
                scrollBeyondLastLine: false,
                tabSize: 4,
                insertSpaces: true,
                lineNumbers: "on",
                roundedSelection: false,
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

            editorReady = true;

            initializeAutoClosingTags();
            initializeEditorEvents();

            updateEditorStatus("Editor pronto");

            if (languageSelect) {
                languageSelect.addEventListener("change", changeEditorLanguage);
            }

            console.log("Nexus Editor iniciado.");

        } catch (error) {
            console.error("Erro ao iniciar Monaco:", error);
            showEditorFallback(container, initialCode);
            updateEditorStatus("Editor básico ativado");
        }
    });
}

function showEditorFallback(container, initialCode) {
    container.innerHTML = "";

    const textarea = document.createElement("textarea");

    textarea.id = "nexusFallbackEditor";
    textarea.value = initialCode;
    textarea.spellcheck = false;

    textarea.style.width = "100%";
    textarea.style.height = "680px";
    textarea.style.minHeight = "500px";
    textarea.style.resize = "vertical";
    textarea.style.background = "#10131b";
    textarea.style.color = "#e5e7eb";
    textarea.style.border = "1px solid #303746";
    textarea.style.padding = "18px";
    textarea.style.fontFamily = "monospace";
    textarea.style.fontSize = "14px";

    container.appendChild(textarea);

    editorReady = true;
}

function getEditorValue() {
    if (editor) {
        return editor.getValue();
    }

    const fallback = $("#nexusFallbackEditor");

    return fallback ? fallback.value : "";
}

function setEditorValue(value) {
    if (editor) {
        editor.setValue(value);
        return;
    }

    const fallback = $("#nexusFallbackEditor");

    if (fallback) {
        fallback.value = value;
    }
}

function changeEditorLanguage() {
    if (!editor || !editorReady) return;

    const language = $("#language")?.value || "html";
    const model = editor.getModel();

    if (!model) return;

    monaco.editor.setModelLanguage(
        model,
        languageMap[language] || language
    );

    updateEditorStatus("Linguagem: " + language);
}

function updateEditorStatus(message) {
    const status = $("#editorStatus");

    if (status) {
        status.textContent = message;
    }
}

/* =========================================
   FECHAMENTO AUTOMÁTICO DE TAGS HTML
========================================= */

function initializeAutoClosingTags() {
    if (!editor) return;

    editor.onDidType((character) => {
        if (character !== ">") return;

        const language = $("#language")?.value || "html";

        if (language !== "html") return;

        const model = editor.getModel();
        const position = editor.getPosition();

        if (!model || !position) return;

        const line = model.getLineContent(position.lineNumber);

        const beforeCursor = line.substring(0, position.column - 1);

        const match = beforeCursor.match(
            /<([a-zA-Z][a-zA-Z0-9-]*)\s*[^<>]*$/
        );

        if (!match) return;

        const tagName = match[1];

        const voidTags = [
            "area",
            "base",
            "br",
            "col",
            "embed",
            "hr",
            "img",
            "input",
            "link",
            "meta",
            "param",
            "source",
            "track",
            "wbr"
        ];

        if (voidTags.includes(tagName.toLowerCase())) return;

        const afterCursor = line.substring(position.column - 1);

        if (/^\s*\/>/.test(afterCursor)) return;

        if (
            new RegExp(
                "^\\s*</" + tagName + "\\s*>",
                "i"
            ).test(afterCursor)
        ) {
            return;
        }

        const closingTag = `</${tagName}>`;

        editor.executeEdits("nexus-auto-close", [{
            range: new monaco.Range(
                position.lineNumber,
                position.column,
                position.lineNumber,
                position.column
            ),
            text: closingTag,
            forceMoveMarkers: true
        }]);

        editor.setPosition(position);
        editor.focus();
    });
}

function initializeEditorEvents() {
    if (!editor) return;

    editor.onDidChangeModelContent(() => {
        updateEditorStatus("Alterações não salvas");
    });
}

/* =========================================
   SALVAR CÓDIGO
========================================= */

function saveCode() {
    const code = getEditorValue();

    if (!code) {
        updateEditorStatus("Não há código para salvar");
        return;
    }

    localStorage.setItem(STORAGE_KEY, code);

    updateEditorStatus("Salvo neste navegador");
}

$("#saveCode")?.addEventListener("click", saveCode);

/* =========================================
   BAIXAR ARQUIVO
========================================= */

function downloadFile(filename, content, type = "text/plain") {
    const blob = new Blob([content], {
        type: type + ";charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename || "projeto.txt";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}

$("#downloadCode")?.addEventListener("click", () => {
    const code = getEditorValue();

    const filename =
        $("#fileName")?.value.trim() || "projeto.html";

    downloadFile(filename, code);

    updateEditorStatus("Download iniciado");
});

/* =========================================
   PRÉ-VISUALIZAÇÃO HTML
========================================= */

function runPreview() {
    const preview = $("#preview");

    if (!preview) return;

    const language = $("#language")?.value || "html";
    const code = getEditorValue();

    if (language !== "html") {
        preview.srcdoc = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <body style="font-family:Arial;padding:20px">
                <h3>Pré-visualização disponível para HTML</h3>
                <p>Para executar esta linguagem, é necessário um ambiente compatível.</p>
            </body>
            </html>
        `;

        updateEditorStatus(
            "Pré-visualização disponível somente para HTML"
        );

        return;
    }

    preview.srcdoc = code;

    updateEditorStatus("Pré-visualização atualizada");
}

$("#runCode")?.addEventListener("click", runPreview);
$("#refreshPreview")?.addEventListener("click", runPreview);

/* =========================================
   GERADOR DE QR CODE
========================================= */

function loadQRCodeLibrary() {
    return new Promise((resolve, reject) => {
        if (window.QRCode) {
            resolve();
            return;
        }

        const existing = document.querySelector(
            'script[data-nexus-qrcode]'
        );

        if (existing) {
            existing.addEventListener("load", resolve, { once: true });
            existing.addEventListener("error", reject, { once: true });
            return;
        }

        const script = document.createElement("script");

        script.src =
            "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

        script.dataset.nexusQrcode = "true";

        script.onload = resolve;
        script.onerror = reject;

        document.head.appendChild(script);
    });
}

async function generateQRCode() {
    const input = $("#qrText");
    const result = $("#qrResult");

    if (!input || !result) return;

    const value = input.value.trim();

    if (!value) {
        result.textContent = "Digite um texto ou endereço primeiro.";
        return;
    }

    result.innerHTML = "";

    try {
        await loadQRCodeLibrary();

        new QRCode(result, {
            text: value,
            width: 220,
            height: 220,
            colorDark: "#111827",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.H
        });

    } catch (error) {
        console.error(error);
        result.textContent =
            "Não foi possível carregar o gerador de QR Code.";
    }
}

$("#generateQR")?.addEventListener("click", generateQRCode);

/* =========================================
   GERADOR DE SENHAS
========================================= */

function secureRandomIndex(max) {
    if (!Number.isSafeInteger(max) || max <= 0) {
        throw new Error("Valor inválido.");
    }

    const range = 256;
    const limit = range - (range % max);
    const random = new Uint8Array(1);

    let value;

    do {
        crypto.getRandomValues(random);
        value = random[0];
    } while (value >= limit);

    return value % max;
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = secureRandomIndex(i + 1);

        [array[i], array[j]] = [array[j], array[i]];
    }

    return array;
}

function generateSecurePassword() {
    const output = $("#passwordResult");

    if (!output) return;

    if (!window.crypto?.getRandomValues) {
        output.textContent =
            "Seu navegador não oferece geração segura de senhas.";
        return;
    }

    const lengthInput = $("#passwordLength");
    const length = Number(lengthInput?.value || 16);

    if (!Number.isInteger(length) || length < 4 || length > 128) {
        output.textContent =
            "Escolha um tamanho entre 4 e 128 caracteres.";
        return;
    }

    const uppercase = $("#includeUpper")?.checked ?? true;
    const numbers = $("#includeNumbers")?.checked ?? true;
    const symbols = $("#includeSymbols")?.checked ?? true;

    const lowercaseChars =
        "abcdefghijklmnopqrstuvwxyz";

    const uppercaseChars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    const numberChars =
        "0123456789";

    const symbolChars =
        "!@#$%&*()-_=+[]{};:,.?";

    let groups = [lowercaseChars];

    if (uppercase) groups.push(uppercaseChars);
    if (numbers) groups.push(numberChars);
    if (symbols) groups.push(symbolChars);

    const allCharacters = groups.join("");

    if (length < groups.length) {
        output.textContent =
            "Aumente o tamanho da senha para incluir todos os tipos escolhidos.";
        return;
    }

    const password = [];

    // Garante pelo menos um caractere de cada grupo.
    groups.forEach((group) => {
        password.push(
            group[secureRandomIndex(group.length)]
        );
    });

    while (password.length < length) {
        password.push(
            allCharacters[
                secureRandomIndex(allCharacters.length)
            ]
        );
    }

    const result = shuffleArray(password).join("");

    if ("value" in output) {
        output.value = result;
    } else {
        output.textContent = result;
    }
}

function copyGeneratedPassword() {
    const output = $("#passwordResult");

    if (!output) return;

    const password =
        "value" in output
            ? output.value
            : output.textContent;

    if (!password || password.includes("Escolha") ||
        password.includes("Aumente") ||
        password.includes("não oferece")) {
        return;
    }

    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(password)
            .then(() => {
                updatePasswordCopyStatus("Senha copiada!");
            })
            .catch(() => {
                updatePasswordCopyStatus(
                    "Não foi possível copiar automaticamente."
                );
            });
    } else {
        updatePasswordCopyStatus(
            "A cópia automática não está disponível neste navegador."
        );
    }
}

function updatePasswordCopyStatus(message) {
    const button = $("#copyPassword");

    if (button) {
        const oldText = button.textContent;
        button.textContent = message;

        setTimeout(() => {
            button.textContent = oldText;
        }, 1800);
    }
}

$("#generatePassword")?.addEventListener(
    "click",
    generateSecurePassword
);

$("#copyPassword")?.addEventListener(
    "click",
    copyGeneratedPassword
);

/* =========================================
   CONVERSOR DE IMAGENS
========================================= */

function convertImage() {
    const input = $("#imageInput");
    const formatSelect = $("#imageFormat");
    const result = $("#imageResult");

    if (!input || !formatSelect || !result) return;

    const file = input.files?.[0];

    if (!file) {
        result.textContent = "Selecione uma imagem primeiro.";
        return;
    }

    if (!file.type.startsWith("image/")) {
        result.textContent = "O arquivo selecionado não é uma imagem.";
        return;
    }

    const allowedTypes = [
        "image/png",
        "image/jpeg",
        "image/webp"
    ];

    const format = formatSelect.value;

    if (!allowedTypes.includes(format)) {
        result.textContent = "Formato de saída não suportado.";
        return;
    }

    const imageURL = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
        try {
            const canvas = document.createElement("canvas");

            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;

            const context = canvas.getContext("2d");

            if (!context) {
                throw new Error("Canvas indisponível.");
            }

            context.drawImage(image, 0, 0);

            canvas.toBlob((blob) => {
                URL.revokeObjectURL(imageURL);

                if (!blob) {
                    result.textContent =
                        "Não foi possível converter a imagem.";
                    return;
                }

                const extension = {
                    "image/png": "png",
                    "image/jpeg": "jpg",
                    "image/webp": "webp"
                }[format];

                const convertedURL = URL.createObjectURL(blob);

                result.innerHTML = "";

                const message = document.createElement("p");
                message.textContent = "Imagem convertida com sucesso.";

                const download = document.createElement("a");
                download.href = convertedURL;
                download.download = `imagem-convertida.${extension}`;
                download.textContent = "Baixar imagem convertida";

                const preview = document.createElement("img");
                preview.src = convertedURL;
                preview.alt = "Pré-visualização da imagem convertida";
                preview.style.maxWidth = "100%";
                preview.style.maxHeight = "260px";
                preview.style.display = "block";
                preview.style.marginTop = "15px";

                result.append(message, download, preview);

            }, format, format === "image/jpeg" ? 0.92 : undefined);

        } catch (error) {
            URL.revokeObjectURL(imageURL);
            console.error(error);
            result.textContent = "Erro ao converter a imagem.";
        }
    };

    image.onerror = () => {
        URL.revokeObjectURL(imageURL);
        result.textContent = "Não foi possível abrir esta imagem.";
    };

    image.src = imageURL;
}

$("#convertImage")?.addEventListener("click", convertImage);

/* =========================================
   GERENCIAMENTO DE PROJETOS
========================================= */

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

    const projects = getProjects();

    list.innerHTML = "";

    if (projects.length === 0) {
        list.textContent = "Nenhum projeto criado ainda.";
        return;
    }

    projects.forEach((project) => {
        const item = document.createElement("div");
        item.className = "project-item";

        const name = document.createElement("span");
        name.textContent = project.name;

        const openButton = document.createElement("button");
        openButton.type = "button";
        openButton.textContent = "Abrir";

        openButton.addEventListener("click", () => {
            openProject(project.id);
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Excluir";

        deleteButton.addEventListener("click", () => {
            deleteProject(project.id);
        });

        item.append(name, openButton, deleteButton);
        list.appendChild(item);
    });
}

function createProject() {
    const name = prompt("Qual será o nome do projeto?");

    if (!name || !name.trim()) return;

    const projects = getProjects();

    const project = {
        id: Date.now().toString(),
        name: name.trim(),
        code: starterCode.html,
        language: "html",
        createdAt: new Date().toISOString()
    };

    projects.push(project);

    saveProjects(projects);
    renderProjects();

    openProject(project.id);
}

function openProject(id) {
    const project = getProjects().find(
        (item) => item.id === id
    );

    if (!project) return;

    currentProject = project.id;

    setEditorValue(project.code);

    const languageSelect = $("#language");

    if (languageSelect) {
        languageSelect.value = project.language;

        if (editor) {
            changeEditorLanguage();
        }
    }

    const filename = $("#fileName");

    if (filename) {
        filename.value = project.name + ".html";
    }

    const editorPage = document.querySelector(
        '.nav-link[data-page="editor"]'
    );

    editorPage?.click();
}

function deleteProject(id) {
    const confirmed = confirm(
        "Deseja realmente excluir este projeto?"
    );

    if (!confirmed) return;

    const projects = getProjects().filter(
        (item) => item.id !== id
    );

    saveProjects(projects);
    renderProjects();
}

$("#newProject")?.addEventListener("click", createProject);

/* =========================================
   SALVAR PROJETO ATUAL
========================================= */

function saveCurrentProject() {
    if (!currentProject) {
        saveCode();
        return;
    }

    const projects = getProjects();

    const project = projects.find(
        (item) => item.id === currentProject
    );

    if (!project) {
        saveCode();
        return;
    }

    project.code = getEditorValue();
    project.language = $("#language")?.value || "html";

    saveProjects(projects);
    localStorage.setItem(STORAGE_KEY, project.code);

    updateEditorStatus("Projeto salvo neste navegador");
}

function initializeProjectSaving() {
    const saveButton = $("#saveCode");

    if (!saveButton) return;

    saveButton.addEventListener("click", saveCurrentProject);
}

/* =========================================
   INICIALIZAÇÃO
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    initializeNavigation();
    initializeMonaco();
    renderProjects();
    initializeProjectSaving();
});
