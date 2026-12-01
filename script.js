
"use strict";

/* =========================================================
   NEXUS — SISTEMA PRINCIPAL
   Navegação, editor, projetos, QR Code, senhas e imagens.
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    const $ = (selector) => document.querySelector(selector);
    const $$ = (selector) => [...document.querySelectorAll(selector)];

    const STORAGE = {
        code: "nexus_editor_code_v1",
        language: "nexus_editor_language_v1",
        filename: "nexus_editor_filename_v1",
        projects: "nexus_projects_v1"
    };

    let editor = null;
    let editorReady = false;
    let fallbackTextarea = null;
    let currentImageUrl = null;

    /* =====================================================
       FUNÇÕES GERAIS
       ===================================================== */

    function showStatus(message, isError = false) {
        const status = $("#editorStatus");
        if (!status) return;

        status.textContent = message;
        status.style.color = isError ? "#ff7070" : "#a78bfa";
    }

    function getCode() {
        if (editorReady && editor) {
            return editor.getValue();
        }

        return fallbackTextarea ? fallbackTextarea.value : "";
    }

    function setCode(value) {
        if (editorReady && editor) {
            editor.setValue(value);
        } else if (fallbackTextarea) {
            fallbackTextarea.value = value;
        }
    }

    function getLanguage() {
        return $("#language")?.value || "html";
    }

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function readProjects() {
        try {
            const projects = JSON.parse(
                localStorage.getItem(STORAGE.projects) || "[]"
            );

            return Array.isArray(projects) ? projects : [];
        } catch {
            return [];
        }
    }

    function saveProjects(projects) {
        localStorage.setItem(STORAGE.projects, JSON.stringify(projects));
    }

    /* =====================================================
       NAVEGAÇÃO ENTRE PÁGINAS
       ===================================================== */

    const pageNames = {
        inicio: "Visão geral",
        editor: "Editor de código",
        sites: "Criador de sites",
        projetos: "Meus projetos",
        qrcode: "Gerador de QR Code",
        senhas: "Gerador de senhas",
        imagens: "Conversor de imagens"
    };

    function showPage(pageId) {
        const target = document.getElementById(pageId);

        if (!target || !target.classList.contains("page")) {
            return;
        }

        $$(".page").forEach((page) => {
            page.classList.toggle("active", page.id === pageId);
        });

        $$(".nav-link").forEach((link) => {
            link.classList.toggle(
                "active",
                link.dataset.page === pageId
            );
        });

        const breadcrumb = $("#breadcrumb");

        if (breadcrumb) {
            breadcrumb.textContent = pageNames[pageId] || pageId;
        }

        if (pageId === "editor" && editorReady) {
            setTimeout(() => editor.layout(), 50);
        }

        if (pageId === "projetos") {
            renderProjects();
        }
    }

    function navigateTo(pageId) {
        showPage(pageId);

        if (location.hash !== `#${pageId}`) {
            history.replaceState(null, "", `#${pageId}`);
        }
    }

    $$(".nav-link").forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();
            navigateTo(link.dataset.page);
        });
    });

    $$('a[href^="#"]').forEach((link) => {
        link.addEventListener("click", (event) => {
            const pageId = link.getAttribute("href").slice(1);

            if (document.getElementById(pageId)?.classList.contains("page")) {
                event.preventDefault();
                navigateTo(pageId);
            }
        });
    });

    const initialPage = location.hash.replace("#", "") || "inicio";
    showPage(initialPage);

    /* =====================================================
       EDITOR MONACO
       ===================================================== */

    const languageSelect = $("#language");
    const fileNameInput = $("#fileName");

    const defaultCode = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Meu projeto</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            background: #f4f4f5;
            color: #18181b;
            padding: 30px;
        }

        h1 {
            color: #6d28d9;
        }
    </style>
</head>
<body>
    <h1>Olá, mundo!</h1>
    <p>Meu primeiro projeto na NEXUS.</p>
</body>
</html>`;

    function createFallbackEditor() {
        const container = $("#monacoEditor");
        if (!container || fallbackTextarea) return;

        container.innerHTML = "";

        fallbackTextarea = document.createElement("textarea");
        fallbackTextarea.id = "nexusFallbackEditor";
        fallbackTextarea.spellcheck = false;
        fallbackTextarea.value =
            localStorage.getItem(STORAGE.code) || defaultCode;

        fallbackTextarea.style.cssText = `
            width: 100%;
            height: 100%;
            min-height: 400px;
            resize: vertical;
            padding: 18px;
            border: 0;
            outline: none;
            background: #101019;
            color: #e4e4e7;
            font: 14px/1.6 Consolas, monospace;
            tab-size: 4;
        `;

        container.appendChild(fallbackTextarea);
        showStatus("Editor alternativo carregado.");
    }

    function initializeMonaco() {
        const container = $("#monacoEditor");

        if (!container) return;

        if (typeof window.require !== "function") {
            createFallbackEditor();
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
                () => {
                    try {
                        const savedCode =
                            localStorage.getItem(STORAGE.code) || defaultCode;

                        const savedLanguage =
                            localStorage.getItem(STORAGE.language) || "html";

                        if (languageSelect) {
                            languageSelect.value = savedLanguage;
                        }

                        if (fileNameInput) {
                            fileNameInput.value =
                                localStorage.getItem(STORAGE.filename) ||
                                "index.html";
                        }

                        editor = window.monaco.editor.create(container, {
                            value: savedCode,
                            language: savedLanguage,
                            theme: "vs-dark",
                            automaticLayout: true,
                            fontSize: 14,
                            fontFamily: "Consolas, monospace",
                            minimap: { enabled: false },
                            scrollBeyondLastLine: false,
                            tabSize: 4,
                            wordWrap: "on",
                            roundedSelection: false,
                            renderWhitespace: "selection",
                            bracketPairColorization: {
                                enabled: true
                            },
                            autoClosingBrackets: "always",
                            autoClosingQuotes: "always",
                            formatOnPaste: true,
                            formatOnType: true,
                            suggestOnTriggerCharacters: true,
                            quickSuggestions: true,
                            padding: {
                                top: 15,
                                bottom: 15
                            }
                        });

                        editorReady = true;

                        editor.onDidChangeModelContent(() => {
                            showStatus("Alterações não salvas.");
                        });

                        showStatus("Editor carregado com sucesso.");
                    } catch (error) {
                        console.error("Erro ao iniciar o Monaco:", error);
                        createFallbackEditor();
                    }
                },
                (error) => {
                    console.error("Erro ao carregar o Monaco:", error);
                    createFallbackEditor();
                }
            );
        } catch (error) {
            console.error(error);
            createFallbackEditor();
        }
    }

    initializeMonaco();

    if (languageSelect) {
        languageSelect.addEventListener("change", () => {
            const language = getLanguage();

            if (editorReady && editor) {
                window.monaco.editor.setModelLanguage(
                    editor.getModel(),
                    language
                );
            }

            localStorage.setItem(STORAGE.language, language);
            showStatus(`Linguagem alterada para ${language}.`);
        });
    }

    if (fileNameInput) {
        fileNameInput.addEventListener("input", () => {
            localStorage.setItem(
                STORAGE.filename,
                fileNameInput.value
            );
        });
    }

    /* =====================================================
       SALVAR CÓDIGO
       ===================================================== */

    $("#saveCode")?.addEventListener("click", () => {
        try {
            localStorage.setItem(STORAGE.code, getCode());
            localStorage.setItem(STORAGE.language, getLanguage());

            localStorage.setItem(
                STORAGE.filename,
                fileNameInput?.value || "projeto"
            );

            showStatus("Projeto salvo neste dispositivo.");
        } catch (error) {
            console.error(error);
            showStatus("Não foi possível salvar o projeto.", true);
        }
    });

    /* =====================================================
       BAIXAR ARQUIVO
       ===================================================== */

    $("#downloadCode")?.addEventListener("click", () => {
        const code = getCode();
        const filename = fileNameInput?.value.trim() || "projeto.txt";

        const blob = new Blob([code], {
            type: "text/plain;charset=utf-8"
        });

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = filename.includes(".")
            ? filename
            : `${filename}.txt`;

        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        showStatus("Download iniciado.");
    });

    /* =====================================================
       EXECUTAR E PRÉ-VISUALIZAR
       ===================================================== */

    function buildPreview() {
        const code = getCode();
        const language = getLanguage();
        const preview = $("#preview");

        if (!preview) return;

        if (!["html", "css", "javascript"].includes(language)) {
            preview.srcdoc = `
                <!DOCTYPE html>
                <html lang="pt-BR">
                <body style="
                    font-family:Arial;
                    padding:25px;
                    color:#444;
                ">
                    <h2>Pré-visualização indisponível</h2>
                    <p>
                        O editor reconhece essa linguagem, mas o
                        GitHub Pages não executa esse código.
                    </p>
                    <p>
                        Para executar essa linguagem será necessário
                        um ambiente de execução apropriado.
                    </p>
                </body>
                </html>
            `;

            return;
        }

        if (language === "html") {
            preview.srcdoc = code;
            return;
        }

        if (language === "css") {
            preview.srcdoc = `
                <!DOCTYPE html>
                <html lang="pt-BR">
                <head>
                    <meta charset="UTF-8">
                    <style>${code}</style>
                </head>
                <body>
                    <h1>Pré-visualização CSS</h1>
                    <p>Este texto usa o CSS do editor.</p>
                    <button>Exemplo de botão</button>
                    <div class="caixa">Exemplo de elemento</div>
                </body>
                </html>
            `;
            return;
        }

        const safeCode = code.replace(/<\/script/gi, "<\\/script");

        preview.srcdoc = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        padding: 20px;
                    }
                    #resultado {
                        margin-top: 20px;
                        padding: 12px;
                        background: #f1f1f1;
                        white-space: pre-wrap;
                    }
                </style>
            </head>
            <body>
                <h2>Execução JavaScript</h2>
                <div id="resultado">Executando...</div>

                <script>
                    const output = document.getElementById("resultado");
                    const originalLog = console.log;

                    console.log = (...args) => {
                        originalLog(...args);
                        output.textContent +=
                            "\\n" + args.map(String).join(" ");
                    };

                    window.onerror = (message) => {
                        output.textContent += "\\nErro: " + message;
                    };

                    try {
                        ${safeCode}
                    } catch (error) {
                        output.textContent = "Erro: " + error.message;
                    }
                <\/script>
            </body>
            </html>
        `;
    }

    $("#runCode")?.addEventListener("click", () => {
        buildPreview();
        showStatus("Pré-visualização atualizada.");
    });

    $("#refreshPreview")?.addEventListener("click", () => {
        buildPreview();
    });

    /* =====================================================
       CRIADOR DE SITES
       ===================================================== */

    const sitePage = $("#sites");

    if (sitePage) {
        const siteButton = sitePage.querySelector(
            'button[data-action="create-site"]'
        );

        siteButton?.addEventListener("click", () => {
            const starter = defaultCode;

            setCode(starter);

            if (languageSelect) {
                languageSelect.value = "html";
                languageSelect.dispatchEvent(new Event("change"));
            }

            if (fileNameInput) {
                fileNameInput.value = "index.html";
            }

            navigateTo("editor");
            showStatus("Modelo inicial carregado no editor.");
        });
    }

    /* =====================================================
       GERADOR DE QR CODE
       ===================================================== */

    function loadQRCodeLibrary() {
        return new Promise((resolve, reject) => {
            if (typeof window.QRCode === "function") {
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

    $("#generateQR")?.addEventListener("click", async () => {
        const input = $("#qrText");
        const result = $("#qrResult");

        if (!input || !result) return;

        const value = input.value.trim();

        if (!value) {
            result.textContent = "Digite um texto ou link primeiro.";
            return;
        }

        if (value.length > 2000) {
            result.textContent = "O conteúdo é muito longo.";
            return;
        }

        result.innerHTML = "Gerando QR Code...";

        try {
            await loadQRCodeLibrary();

            result.innerHTML = "";

            const qrContainer = document.createElement("div");
            qrContainer.id = "nexusQRCode";

            result.appendChild(qrContainer);

            new window.QRCode(qrContainer, {
                text: value,
                width: 220,
                height: 220,
                colorDark: "#111111",
                colorLight: "#ffffff",
                correctLevel: window.QRCode.CorrectLevel.H
            });

            const downloadButton = document.createElement("button");
            downloadButton.type = "button";
            downloadButton.textContent = "Baixar QR Code";

            downloadButton.addEventListener("click", () => {
                const image = qrContainer.querySelector("img");
                const canvas = qrContainer.querySelector("canvas");

                let url = null;

                if (image?.src) {
                    url = image.src;
                } else if (canvas) {
                    url = canvas.toDataURL("image/png");
                }

                if (!url) return;

                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = "nexus-qrcode.png";
                anchor.click();
            });

            result.appendChild(downloadButton);
        } catch (error) {
            console.error(error);
            result.textContent =
                "Não foi possível carregar o gerador. Verifique sua conexão.";
        }
    });

    /* =====================================================
       GERADOR DE SENHAS
       ===================================================== */

    function secureRandomInt(max) {
        if (!window.crypto?.getRandomValues) {
            throw new Error("Navegador sem gerador seguro disponível.");
        }

        const range = 0x100000000;
        const limit = range - (range % max);
        const array = new Uint32Array(1);

        let value;

        do {
            window.crypto.getRandomValues(array);
            value = array[0];
        } while (value >= limit);

        return value % max;
    }

    function secureShuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = secureRandomInt(i + 1);
            [array[i], array[j]] = [array[j], array[i]];
        }

        return array;
    }

    $("#generatePassword")?.addEventListener("click", () => {
        const lengthInput = $("#passwordLength");
        const result = $("#passwordResult");

        if (!lengthInput || !result) return;

        const length = Math.min(
            64,
            Math.max(8, Number(lengthInput.value) || 16)
        );

        let characters = "abcdefghijklmnopqrstuvwxyz";
        const required = [];

        if ($("#includeUpper")?.checked) {
            const set = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
            characters += set;
            required.push(set[secureRandomInt(set.length)]);
        }

        if ($("#includeNumbers")?.checked) {
            const set = "0123456789";
            characters += set;
            required.push(set[secureRandomInt(set.length)]);
        }

        if ($("#includeSymbols")?.checked) {
            const set = "!@#$%&*_-+=?";
            characters += set;
            required.push(set[secureRandomInt(set.length)]);
        }

        if (required.length > length) {
            result.textContent = "Configuração inválida.";
            return;
        }

        try {
            const password = [...required];

            while (password.length < length) {
                password.push(
                    characters[secureRandomInt(characters.length)]
                );
            }

            secureShuffle(password);

            result.textContent = password.join("");
        } catch (error) {
            console.error(error);
            result.textContent = "Não foi possível gerar a senha.";
        }
    });

    $("#copyPassword")?.addEventListener("click", async () => {
        const result = $("#passwordResult");
        const password = result?.textContent.trim();

        if (!password) return;

        try {
            await navigator.clipboard.writeText(password);
            result.textContent = password;
            showStatus("Senha copiada.");
        } catch {
            showStatus(
                "Não foi possível copiar. Selecione e copie manualmente.",
                true
            );
        }
    });

    /* =====================================================
       CONVERSOR DE IMAGENS
       ===================================================== */

    $("#convertImage")?.addEventListener("click", async () => {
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

        if (file.size > 20 * 1024 * 1024) {
            result.textContent = "A imagem deve ter no máximo 20 MB.";
            return;
        }

        const format = formatSelect.value;
        const mimeTypes = {
            png: "image/png",
            jpg: "image/jpeg",
            webp: "image/webp"
        };

        const mime = mimeTypes[format];

        if (!mime) {
            result.textContent = "Formato selecionado inválido.";
            return;
        }

        result.textContent = "Convertendo imagem...";

        try {
            const imageUrl = URL.createObjectURL(file);
            const image = new Image();

            image.onload = () => {
                try {
                    const canvas = document.createElement("canvas");

                    canvas.width = image.naturalWidth;
                    canvas.height = image.naturalHeight;

                    const context = canvas.getContext("2d");

                    if (!context) {
                        throw new Error("Não foi possível criar o canvas.");
                    }

                    if (format === "jpg") {
                        context.fillStyle = "#ffffff";
                        context.fillRect(0, 0, canvas.width, canvas.height);
                    }

                    context.drawImage(image, 0, 0);

                    canvas.toBlob((blob) => {
                        URL.revokeObjectURL(imageUrl);

                        if (!blob) {
                            result.textContent =
                                "Não foi possível converter essa imagem.";
                            return;
                        }

                        if (currentImageUrl) {
                            URL.revokeObjectURL(currentImageUrl);
                        }

                        currentImageUrl = URL.createObjectURL(blob);

                        result.innerHTML = "";

                        const preview = document.createElement("img");
                        preview.src = currentImageUrl;
                        preview.alt = "Imagem convertida";
                        preview.style.cssText = `
                            display:block;
                            max-width:100%;
                            max-height:250px;
                            margin:12px 0;
                            object-fit:contain;
                        `;

                        const download = document.createElement("a");
                        download.href = currentImageUrl;
                        download.download =
                            `${file.name.replace(/\.[^.]+$/, "")}.${format}`;
                        download.textContent = "Baixar imagem convertida";

                        result.append(preview, download);
                    }, mime, format === "jpg" ? 0.92 : undefined);
                } catch (error) {
                    URL.revokeObjectURL(imageUrl);
                    console.error(error);
                    result.textContent = "Erro ao converter a imagem.";
                }
            };

            image.onerror = () => {
                URL.revokeObjectURL(imageUrl);
                result.textContent = "Não foi possível abrir essa imagem.";
            };

            image.src = imageUrl;
        } catch (error) {
            console.error(error);
            result.textContent = "Ocorreu um erro durante a conversão.";
        }
    });

    /* =====================================================
       SISTEMA DE PROJETOS
       ===================================================== */

    function renderProjects() {
        const list = $("#projectList");
        if (!list) return;

        const projects = readProjects();
        list.innerHTML = "";

        if (projects.length === 0) {
            const empty = document.createElement("p");
            empty.textContent = "Você ainda não possui projetos salvos.";
            list.appendChild(empty);
            return;
        }

        projects.forEach((project) => {
            const card = document.createElement("div");
            card.className = "project-card";

            const title = document.createElement("h3");
            title.textContent = project.name;

            const info = document.createElement("p");
            info.textContent =
                `${project.language} • ${project.filename}`;

            const openButton = document.createElement("button");
            openButton.type = "button";
            openButton.textContent = "Abrir projeto";

            openButton.addEventListener("click", () => {
                setCode(project.code);

                if (languageSelect) {
                    languageSelect.value = project.language;
                    languageSelect.dispatchEvent(new Event("change"));
                }

                if (fileNameInput) {
                    fileNameInput.value = project.filename;
                }

                navigateTo("editor");
                showStatus(`Projeto "${project.name}" aberto.`);
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "Excluir";

            deleteButton.addEventListener("click", () => {
                const confirmed = window.confirm(
                    `Excluir o projeto "${project.name}"?`
                );

                if (!confirmed) return;

                saveProjects(
                    readProjects().filter((item) => item.id !== project.id)
                );

                renderProjects();
            });

            card.append(title, info, openButton, deleteButton);
            list.appendChild(card);
        });
    }

    $("#newProject")?.addEventListener("click", () => {
        const name = window.prompt("Qual será o nome do projeto?");

        if (!name || !name.trim()) return;

        const projects = readProjects();

        const project = {
            id: `${Date.now()}-${secureRandomInt(1000000)}`,
            name: name.trim().slice(0, 60),
            filename: fileNameInput?.value.trim() || "projeto.txt",
            language: getLanguage(),
            code: getCode(),
            createdAt: new Date().toISOString()
        };

        projects.push(project);

        try {
            saveProjects(projects);
            renderProjects();
            showStatus("Projeto salvo na lista.");
        } catch (error) {
            console.error(error);
            showStatus("Não foi possível salvar o projeto.", true);
        }
    });

    renderProjects();

    /* =====================================================
       FINALIZAÇÃO
       ===================================================== */

    window.addEventListener("beforeunload", () => {
        if (currentImageUrl) {
            URL.revokeObjectURL(currentImageUrl);
        }
    });

    console.log("NEXUS carregada.");
});
