
"use strict";

document.addEventListener("DOMContentLoaded", () => {

    /* =========================================
       NEXUS — CONFIGURAÇÕES
    ========================================= */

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
    let currentCode = "";
    let currentImageUrl = null;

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

    currentCode = localStorage.getItem(STORAGE.code) || defaultCode;

    /* =========================================
       FUNÇÕES GERAIS
    ========================================= */

    function showStatus(message, error = false) {
        const status = $("#editorStatus");

        if (!status) return;

        status.textContent = message;
        status.style.color = error ? "#ff7070" : "#a78bfa";
    }

    function getCode() {
        if (editorReady && editor) {
            return editor.getValue();
        }

        if (fallbackTextarea) {
            return fallbackTextarea.value;
        }

        return currentCode;
    }

    function setCode(code) {
        currentCode = String(code);

        if (editorReady && editor) {
            editor.setValue(currentCode);
        } else if (fallbackTextarea) {
            fallbackTextarea.value = currentCode;
        }
    }

    function getLanguage() {
        return $("#language")?.value || "html";
    }

    function getFilename() {
        return $("#fileName")?.value.trim() || "projeto.txt";
    }

    function readProjects() {
        try {
            const data = JSON.parse(
                localStorage.getItem(STORAGE.projects) || "[]"
            );

            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    }

    function saveProjects(projects) {
        localStorage.setItem(
            STORAGE.projects,
            JSON.stringify(projects)
        );
    }

    /* =========================================
       NAVEGAÇÃO
    ========================================= */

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
            setTimeout(() => editor.layout(), 100);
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

            if (
                document.getElementById(pageId)?.classList.contains("page")
            ) {
                event.preventDefault();
                navigateTo(pageId);
            }
        });
    });

    const initialPage = location.hash.slice(1) || "inicio";
    showPage(initialPage);

    /* =========================================
       EDITOR DE CÓDIGO — MONACO
    ========================================= */

    const editorContainer = $("#monacoEditor");
    const languageSelect = $("#language");
    const fileNameInput = $("#fileName");

    function prepareEditorArea() {
        if (!editorContainer) {
            console.error(
                "NEXUS: não foi encontrado o elemento #monacoEditor no HTML."
            );
            return false;
        }

        // O editor ocupa o espaço da mensagem de carregamento.
        editorContainer.style.display = "block";
        editorContainer.style.position = "relative";
        editorContainer.style.width = "100%";
        editorContainer.style.height = "680px";
        editorContainer.style.minHeight = "680px";
        editorContainer.style.maxHeight = "none";
        editorContainer.style.overflow = "hidden";

        return true;
    }

    function createFallbackEditor() {
        if (!prepareEditorArea()) return;

        editorContainer.innerHTML = "";

        fallbackTextarea = document.createElement("textarea");
        fallbackTextarea.id = "nexusFallbackEditor";
        fallbackTextarea.spellcheck = false;
        fallbackTextarea.value = currentCode;

        fallbackTextarea.style.cssText = `
            display: block;
            width: 100%;
            height: 100%;
            min-height: 680px;
            box-sizing: border-box;
            resize: none;
            padding: 22px;
            border: none;
            outline: none;
            background: #0e111b;
            color: #e4e4e7;
            font: 15px/1.7 Consolas, monospace;
            tab-size: 4;
        `;

        fallbackTextarea.addEventListener("input", () => {
            currentCode = fallbackTextarea.value;
            showStatus("Alterações não salvas.");
        });

        editorContainer.appendChild(fallbackTextarea);

        showStatus("Editor alternativo carregado.");
    }

    function initializeMonaco() {
        if (!prepareEditorArea()) return;

        // Recupera as informações salvas.
        const savedLanguage =
            localStorage.getItem(STORAGE.language) || "html";

        const savedFilename =
            localStorage.getItem(STORAGE.filename) || "index.html";

        if (languageSelect) {
            languageSelect.value = savedLanguage;
        }

        if (fileNameInput) {
            fileNameInput.value = savedFilename;
        }

        // Se a biblioteca não carregar, usa o editor alternativo.
        if (
            typeof window.require !== "function" ||
            !window.require.config
        ) {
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

                function () {
                    try {
                        // Remove a mensagem de carregamento.
                        editorContainer.innerHTML = "";

                        // Cria o Monaco DENTRO do elemento correto.
                        editor = window.monaco.editor.create(
                            editorContainer,
                            {
                                value: currentCode,
                                language: savedLanguage,
                                theme: "vs-dark",

                                automaticLayout: true,

                                fontSize: 15,
                                fontFamily: "Consolas, monospace",

                                minimap: {
                                    enabled: true
                                },

                                scrollBeyondLastLine: false,
                                tabSize: 4,
                                wordWrap: "on",

                                roundedSelection: false,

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
                                    top: 18,
                                    bottom: 18
                                }
                            }
                        );

                        editorReady = true;

                        editor.onDidChangeModelContent(() => {
                            currentCode = editor.getValue();
                            showStatus("Alterações não salvas.");
                        });

                        // Força o tamanho correto após inicializar.
                        setTimeout(() => {
                            editor.layout();
                        }, 200);

                        showStatus("Ambiente de desenvolvimento pronto.");

                    } catch (error) {
                        console.error("Erro ao criar o editor:", error);
                        createFallbackEditor();
                    }
                },

                function (error) {
                    console.error("Erro ao carregar Monaco:", error);
                    createFallbackEditor();
                }
            );

        } catch (error) {
            console.error("Erro de inicialização:", error);
            createFallbackEditor();
        }
    }

    initializeMonaco();

    // Troca a linguagem do editor.
    languageSelect?.addEventListener("change", () => {
        const language = getLanguage();

        localStorage.setItem(STORAGE.language, language);

        if (editorReady && editor) {
            window.monaco.editor.setModelLanguage(
                editor.getModel(),
                language
            );
        }

        showStatus(`Linguagem alterada para ${language}.`);
    });

    // Salva o nome do arquivo.
    fileNameInput?.addEventListener("input", () => {
        localStorage.setItem(STORAGE.filename, getFilename());
    });

    /* =========================================
       SALVAR CÓDIGO
    ========================================= */

    $("#saveCode")?.addEventListener("click", () => {
        try {
            currentCode = getCode();

            localStorage.setItem(STORAGE.code, currentCode);
            localStorage.setItem(STORAGE.language, getLanguage());
            localStorage.setItem(STORAGE.filename, getFilename());

            showStatus("Código salvo neste dispositivo.");
        } catch (error) {
            console.error(error);
            showStatus("Erro ao salvar o código.", true);
        }
    });

    /* =========================================
       BAIXAR CÓDIGO
    ========================================= */

    $("#downloadCode")?.addEventListener("click", () => {
        const blob = new Blob([getCode()], {
            type: "text/plain;charset=utf-8"
        });

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = getFilename();

        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        showStatus("Download iniciado.");
    });

    /* =========================================
       PRÉ-VISUALIZAÇÃO
    ========================================= */

    function buildPreview() {
        const preview = $("#preview");

        if (!preview) return;

        const code = getCode();
        const language = getLanguage();

        if (!["html", "css", "javascript"].includes(language)) {
            preview.srcdoc = `
                <!DOCTYPE html>
                <html lang="pt-BR">
                <body style="font-family:Arial;padding:25px;color:#444">
                    <h2>Pré-visualização indisponível</h2>
                    <p>Esta linguagem pode ser editada no NEXUS,
                    mas precisa de um ambiente de execução próprio.</p>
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
                    <p>Este texto utiliza o CSS escrito no editor.</p>
                    <button>Botão de exemplo</button>
                    <div class="caixa">Elemento de exemplo</div>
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
                        font-family: Arial;
                        padding: 20px;
                    }

                    #resultado {
                        padding: 12px;
                        background: #eeeeee;
                        white-space: pre-wrap;
                    }
                </style>
            </head>
            <body>
                <h2>Execução JavaScript</h2>
                <div id="resultado">Executando...</div>

                <script>
                    const output = document.getElementById("resultado");

                    console.log = (...args) => {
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

    $("#refreshPreview")?.addEventListener("click", buildPreview);

    /* =========================================
       CRIADOR DE SITES
    ========================================= */

    $$('[data-action="create-site"]').forEach((button) => {
        button.addEventListener("click", () => {
            setCode(defaultCode);

            if (languageSelect) {
                languageSelect.value = "html";
                languageSelect.dispatchEvent(new Event("change"));
            }

            if (fileNameInput) {
                fileNameInput.value = "index.html";
            }

            navigateTo("editor");
            showStatus("Modelo de site carregado.");
        });
    });

    /* =========================================
       GERADOR DE QR CODE
    ========================================= */

    function loadQRCodeLibrary() {
        return new Promise((resolve, reject) => {
            if (typeof window.QRCode === "function") {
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

    $("#generateQR")?.addEventListener("click", async () => {
        const input = $("#qrText");
        const result = $("#qrResult");

        if (!input || !result) return;

        const value = input.value.trim();

        if (!value) {
            result.textContent = "Digite um texto ou link.";
            return;
        }

        if (value.length > 2000) {
            result.textContent = "O conteúdo é muito longo.";
            return;
        }

        result.textContent = "Gerando QR Code...";

        try {
            await loadQRCodeLibrary();

            result.innerHTML = "";

            const container = document.createElement("div");
            result.appendChild(container);

            new window.QRCode(container, {
                text: value,
                width: 220,
                height: 220,
                colorDark: "#111111",
                colorLight: "#ffffff",
                correctLevel: window.QRCode.CorrectLevel.H
            });

            const download = document.createElement("button");
            download.textContent = "Baixar QR Code";

            download.addEventListener("click", () => {
                const canvas = container.querySelector("canvas");
                const image = container.querySelector("img");

                const url = canvas
                    ? canvas.toDataURL("image/png")
                    : image?.src;

                if (!url) return;

                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = "nexus-qrcode.png";
                anchor.click();
            });

            result.appendChild(download);

        } catch (error) {
            console.error(error);
            result.textContent =
                "Não foi possível carregar o gerador de QR Code.";
        }
    });

    /* =========================================
       GERADOR DE SENHAS
    ========================================= */

    function secureRandomInt(max) {
        if (!window.crypto?.getRandomValues) {
            throw new Error("Gerador seguro indisponível.");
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

    function shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = secureRandomInt(i + 1);
            [array[i], array[j]] = [array[j], array[i]];
        }

        return array;
    }

    $("#generatePassword")?.addEventListener("click", () => {
        const result = $("#passwordResult");
        const lengthInput = $("#passwordLength");

        if (!result || !lengthInput) return;

        const length = Math.max(
            8,
            Math.min(64, Number(lengthInput.value) || 16)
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

        try {
            const password = [...required];

            while (password.length < length) {
                password.push(
                    characters[secureRandomInt(characters.length)]
                );
            }

            result.textContent = shuffle(password).join("");

        } catch (error) {
            console.error(error);
            result.textContent = "Erro ao gerar senha.";
        }
    });

    $("#copyPassword")?.addEventListener("click", async () => {
        const result = $("#passwordResult");
        const password = result?.textContent.trim();

        if (!password) return;

        try {
            await navigator.clipboard.writeText(password);
            showStatus("Senha copiada.");
        } catch (error) {
            console.error(error);
            showStatus("Não foi possível copiar a senha.", true);
        }
    });

    /* =========================================
       CONVERSOR DE IMAGENS
    ========================================= */

    $("#convertImage")?.addEventListener("click", () => {
        const input = $("#imageInput");
        const formatSelect = $("#imageFormat");
        const result = $("#imageResult");

        if (!input || !formatSelect || !result) return;

        const file = input.files?.[0];

        if (!file) {
            result.textContent = "Selecione uma imagem.";
            return;
        }

        if (!file.type.startsWith("image/")) {
            result.textContent = "Arquivo inválido.";
            return;
        }

        if (file.size > 20 * 1024 * 1024) {
            result.textContent = "A imagem deve ter no máximo 20 MB.";
            return;
        }

        const formats = {
            png: "image/png",
            jpg: "image/jpeg",
            webp: "image/webp"
        };

        const format = formatSelect.value;
        const mime = formats[format];

        if (!mime) {
            result.textContent = "Formato inválido.";
            return;
        }

        result.textContent = "Convertendo...";

        const sourceUrl = URL.createObjectURL(file);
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

                if (format === "jpg") {
                    context.fillStyle = "#ffffff";
                    context.fillRect(0, 0, canvas.width, canvas.height);
                }

                context.drawImage(image, 0, 0);
                URL.revokeObjectURL(sourceUrl);

                canvas.toBlob((blob) => {
                    if (!blob) {
                        result.textContent = "Falha na conversão.";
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
                    preview.style.cssText =
                        "display:block;max-width:100%;max-height:250px;margin:12px 0;";

                    const download = document.createElement("a");
                    download.href = currentImageUrl;
                    download.download =
                        `${file.name.replace(/\.[^.]+$/, "")}.${format}`;
                    download.textContent = "Baixar imagem convertida";

                    result.append(preview, download);

                }, mime, format === "jpg" ? 0.92 : undefined);

            } catch (error) {
                URL.revokeObjectURL(sourceUrl);
                console.error(error);
                result.textContent = "Erro na conversão.";
            }
        };

        image.onerror = () => {
            URL.revokeObjectURL(sourceUrl);
            result.textContent = "Não foi possível abrir a imagem.";
        };

        image.src = sourceUrl;
    });

    /* =========================================
       SISTEMA DE PROJETOS
    ========================================= */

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
            openButton.textContent = "Abrir projeto";
            openButton.type = "button";

            openButton.addEventListener("click", () => {
                setCode(project.code);

                if (languageSelect) {
                    languageSelect.value = project.language;
                    languageSelect.dispatchEvent(
                        new Event("change")
                    );
                }

                if (fileNameInput) {
                    fileNameInput.value = project.filename;
                }

                navigateTo("editor");
                showStatus("Projeto aberto.");
            });

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Excluir";
            deleteButton.type = "button";

            deleteButton.addEventListener("click", () => {
                if (!confirm(`Excluir "${project.name}"?`)) {
                    return;
                }

                saveProjects(
                    readProjects().filter(
                        (item) => item.id !== project.id
                    )
                );

                renderProjects();
            });

            card.append(
                title,
                info,
                openButton,
                deleteButton
            );

            list.appendChild(card);
        });
    }

    $("#newProject")?.addEventListener("click", () => {
        const name = prompt("Nome do projeto:");

        if (!name?.trim()) return;

        const projects = readProjects();

        projects.push({
            id: `${Date.now()}-${secureRandomInt(1000000)}`,
            name: name.trim().slice(0, 60),
            filename: getFilename(),
            language: getLanguage(),
            code: getCode(),
            createdAt: new Date().toISOString()
        });

        try {
            saveProjects(projects);
            renderProjects();
            showStatus("Projeto criado e salvo.");
        } catch (error) {
            console.error(error);
            showStatus("Não foi possível salvar o projeto.", true);
        }
    });

    renderProjects();

    /* =========================================
       FINALIZAÇÃO
    ========================================= */

    window.addEventListener("beforeunload", () => {
        if (currentImageUrl) {
            URL.revokeObjectURL(currentImageUrl);
        }
    });

    console.log("NEXUS inicializada.");

});
