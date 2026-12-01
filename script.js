
"use strict";

/* ==========================================
   NEXUS PLATFORM — CORE SYSTEM
========================================== */

const Nexus = (() => {

    const $ = id => document.getElementById(id);

    const STORAGE = {
        code: "nexus_editor_",
        projects: "nexus_projects_v1"
    };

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

    const examples = {
        html: `<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>Meu projeto Nexus</title>
</head>
<body>
    <h1>Olá, Nexus!</h1>
    <p>Meu primeiro projeto.</p>
</body>
</html>`,

        css: `body {
    background: #10121c;
    color: white;
    font-family: Arial, sans-serif;
}

h1 {
    color: #9166ff;
}`,

        javascript: `const mensagem = "Olá, Nexus!";

console.log(mensagem);`,

        python: `print("Olá, Nexus!")

nome = "Desenvolvedor"
print(nome)`,

        php: `<?php

echo "Olá, Nexus!";

?>`,

        c: `#include <stdio.h>

int main() {
    printf("Olá, Nexus!");
    return 0;
}`,

        cpp: `#include <iostream>
using namespace std;

int main() {
    cout << "Olá, Nexus!";
    return 0;
}`,

        csharp: `using System;

class Program {
    static void Main() {
        Console.WriteLine("Olá, Nexus!");
    }
}`,

        java: `public class Main {
    public static void main(String[] args) {
        System.out.println("Olá, Nexus!");
    }
}`,

        typescript: `const mensagem: string = "Olá, Nexus!";

console.log(mensagem);`,

        sql: `CREATE TABLE usuarios (
    id INTEGER PRIMARY KEY,
    nome VARCHAR(100)
);

SELECT * FROM usuarios;`,

        ruby: `mensagem = "Olá, Nexus!"

puts mensagem`,

        go: `package main

import "fmt"

func main() {
    fmt.Println("Olá, Nexus!")
}`,

        rust: `fn main() {
    println!("Olá, Nexus!");
}`,

        lua: `local mensagem = "Olá, Nexus!"

print(mensagem)`
    };

    let editor = null;
    let editorMode = "loading";
    let fallbackEditor = null;
    let currentLanguage = "html";
    let activeProjectId = null;
    let qrLibraryPromise = null;
    let previewTimer = null;

    /* ==========================================
       STORAGE
    ========================================== */

    function readStorage(key, fallback) {
        try {
            const value = localStorage.getItem(key);
            return value === null ? fallback : JSON.parse(value);
        } catch (error) {
            console.error("Erro ao ler armazenamento:", error);
            return fallback;
        }
    }

    function writeStorage(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (error) {
            console.error("Erro ao salvar:", error);
            alert("Não foi possível salvar. O armazenamento pode estar cheio ou bloqueado.");
            return false;
        }
    }

    function getCode() {
        if (editor && editorMode === "monaco") {
            return editor.getValue();
        }

        if (fallbackEditor) {
            return fallbackEditor.value;
        }

        return "";
    }

    function setCode(value) {
        if (editor && editorMode === "monaco") {
            editor.setValue(value);
        } else if (fallbackEditor) {
            fallbackEditor.value = value;
        }
    }

    function updateStatus(message) {
        const status = $("editorStatus");
        if (status) status.textContent = message;
    }

    /* ==========================================
       NAVIGATION
    ========================================== */

    const pageNames = {
        inicio: "Visão geral",
        editor: "Editor de código",
        sites: "Criador de sites",
        qrcode: "Gerador de QR Code",
        senhas: "Gerador de senhas",
        imagens: "Conversor de imagens",
        projetos: "Meus projetos"
    };

    function navigate() {
        const requested = location.hash.replace("#", "");
        const page = pageNames[requested] ? requested : "inicio";

        document.querySelectorAll(".page").forEach(section => {
            section.classList.toggle("active", section.id === page);
        });

        document.querySelectorAll(".nav-link").forEach(link => {
            link.classList.toggle(
                "active",
                link.dataset.page === page
            );
        });

        const breadcrumb = $("breadcrumb");
        if (breadcrumb) breadcrumb.textContent = pageNames[page];

        if (page === "editor" && editor && editorMode === "monaco") {
            setTimeout(() => editor.layout(), 50);
        }

        if (page === "projetos") {
            renderProjects();
        }

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function initNavigation() {
        window.addEventListener("hashchange", navigate);

        document.querySelectorAll('a[href^="#"]').forEach(link => {
            link.addEventListener("click", () => {
                const target = link.getAttribute("href");

                if (location.hash === target) {
                    navigate();
                }
            });
        });

        navigate();
    }

    /* ==========================================
       CODE EDITOR
    ========================================== */

    function getLanguage() {
        return $("language")?.value || "html";
    }

    function updateFileName() {
        const name = $("fileName");
        if (name) {
            name.textContent = "index." + extensions[currentLanguage];
        }
    }

    function setEditorLanguage(language) {
        currentLanguage = language;

        if (editor && editorMode === "monaco") {
            const model = editor.getModel();

            if (model) {
                monaco.editor.setModelLanguage(
                    model,
                    monacoLanguages[language]
                );
            }
        }

        updateFileName();
        updateStatus("Linguagem: " + language.toUpperCase());
    }

    function saveCurrentCode() {
        const code = getCode();

        try {
            localStorage.setItem(
                STORAGE.code + currentLanguage,
                code
            );
        } catch (error) {
            console.error(error);
            alert("Não foi possível salvar o código.");
            return false;
        }

        if (activeProjectId) {
            const projects = getProjects();
            const project = projects.find(
                item => item.id === activeProjectId
            );

            if (project) {
                project.code = code;
                project.language = currentLanguage;

                if (!writeStorage(STORAGE.projects, projects)) {
                    return false;
                }
            }
        }

        updateStatus("Código salvo localmente.");
        return true;
    }

    function changeLanguage() {
        const language = getLanguage();

        if (!extensions[language]) return;

        if (currentLanguage !== language) {
            try {
                localStorage.setItem(
                    STORAGE.code + currentLanguage,
                    getCode()
                );
            } catch (error) {
                console.warn("Não foi possível salvar a versão anterior.");
            }
        }

        currentLanguage = language;

        let savedCode = null;

        try {
            savedCode = localStorage.getItem(
                STORAGE.code + language
            );
        } catch (error) {
            console.warn(error);
        }

        setCode(savedCode !== null ? savedCode : examples[language]);

        setEditorLanguage(language);
        updatePreview();
    }

    function downloadCode() {
        const code = getCode();

        if (!code.trim()) {
            alert("Não há código para baixar.");
            return;
        }

        const extension = extensions[currentLanguage];
        const blob = new Blob(
            [code],
            { type: "text/plain;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "index." + extension;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        updateStatus("Arquivo baixado.");
    }

    function loadMonaco() {
        const container = $("monacoEditor");

        if (!container) return;

        if (typeof require === "undefined") {
            createFallbackEditor();
            return;
        }

        window.MonacoEnvironment = {
            getWorkerUrl: function () {
                const workerCode =
                    "self.MonacoEnvironment = { baseUrl: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/' }; " +
                    "importScripts('https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs/base/worker/workerMain.js');";

                return "data:text/javascript;charset=utf-8," +
                    encodeURIComponent(workerCode);
            }
        };

        require.config({
            paths: {
                vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.52.2/min/vs"
            }
        });

        require(
            ["vs/editor/editor.main"],
            function () {
                try {
                    editor = monaco.editor.create(container, {
                        value: examples.html,
                        language: "html",
                        theme: "vs-dark",
                        automaticLayout: true,
                        fontSize: 13,
                        fontFamily: "Consolas, monospace",
                        minimap: { enabled: true },
                        scrollBeyondLastLine: false,
                        wordWrap: "on",
                        tabSize: 4,
                        roundedSelection: false,
                        cursorBlinking: "smooth",
                        smoothScrolling: true,
                        padding: { top: 15 }
                    });

                    editorMode = "monaco";

                    editor.onDidChangeModelContent(() => {
                        clearTimeout(previewTimer);
                        previewTimer = setTimeout(updatePreview, 600);
                        updateStatus("Alterações não salvas");
                    });

                    const language = getLanguage();
                    currentLanguage = language;
                    setEditorLanguage(language);

                    const saved = localStorage.getItem(
                        STORAGE.code + language
                    );

                    setCode(saved !== null ? saved : examples[language]);

                    updatePreview();
                    updateStatus("Editor pronto.");

                } catch (error) {
                    console.error("Erro ao iniciar Monaco:", error);
                    createFallbackEditor();
                }
            },
            function (error) {
                console.error("Monaco indisponível:", error);
                createFallbackEditor();
            }
        );
    }

    function createFallbackEditor() {
        const container = $("monacoEditor");
        if (!container) return;

        editorMode = "fallback";
        container.innerHTML = "";

        fallbackEditor = document.createElement("textarea");
        fallbackEditor.id = "nexusFallbackEditor";
        fallbackEditor.spellcheck = false;
        fallbackEditor.value = examples[getLanguage()] || "";

        fallbackEditor.style.cssText = `
            width:100%;
            height:460px;
            resize:vertical;
            background:#0e111b;
            color:#e4e5f5;
            border:0;
            outline:0;
            padding:20px;
            font:13px/1.7 Consolas,monospace;
        `;

        container.appendChild(fallbackEditor);

        fallbackEditor.addEventListener("input", () => {
            clearTimeout(previewTimer);
            previewTimer = setTimeout(updatePreview, 600);
            updateStatus("Alterações não salvas");
        });

        currentLanguage = getLanguage();
        updateFileName();
        updateStatus("Editor alternativo carregado.");

        const saved = localStorage.getItem(
            STORAGE.code + currentLanguage
        );

        setCode(saved !== null ? saved : examples[currentLanguage]);
        updatePreview();
    }

    /* ==========================================
       PREVIEW
    ========================================== */

    function updatePreview() {
        const frame = $("preview");
        if (!frame) return;

        const language = currentLanguage;
        const code = getCode();

        if (language === "html") {
            frame.srcdoc = code;
            return;
        }

        if (language === "css") {
            frame.srcdoc = `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <style>${code}</style>
                </head>
                <body>
                    <h1>Pré-visualização CSS</h1>
                    <p>Visualização do seu estilo.</p>
                    <button>Exemplo de botão</button>
                </body>
                </html>
            `;
            return;
        }

        if (language === "javascript") {
            const safeCode = code.replace(/<\/script/gi, "<\\/script");

            frame.srcdoc = `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <title>JavaScript Preview</title>
                </head>
                <body>
                    <h2>JavaScript Preview</h2>
                    <p>Abra o console do navegador para ver os logs.</p>
                    <script>${safeCode}<\/script>
                </body>
                </html>
            `;
            return;
        }

        frame.srcdoc = `
            <!DOCTYPE html>
            <html>
            <body style="font-family:Arial;padding:25px;color:#333">
                <h2>Pré-visualização indisponível</h2>
                <p>Esta linguagem precisa de um compilador ou interpretador próprio.</p>
                <p>Seu código continua disponível no editor para salvar e baixar.</p>
            </body>
            </html>
        `;
    }

    function runCode() {
        const language = currentLanguage;

        if (["html", "css", "javascript"].includes(language)) {
            updatePreview();
            location.hash = "#editor";
            updateStatus("Pré-visualização atualizada.");
        } else {
            alert(
                "A edição está disponível para " +
                language.toUpperCase() +
                ", mas sua execução precisa de um ambiente externo."
            );
        }
    }

    /* ==========================================
       PROJECT MANAGER
    ========================================== */

    function getProjects() {
        const projects = readStorage(STORAGE.projects, []);
        return Array.isArray(projects) ? projects : [];
    }

    function createProject() {
        const name = prompt("Qual será o nome do projeto?");

        if (!name || !name.trim()) return;

        const project = {
            id: Date.now().toString(36) +
                Math.random().toString(36).slice(2, 8),
            name: name.trim().slice(0, 60),
            language: currentLanguage,
            code: getCode(),
            createdAt: new Date().toISOString()
        };

        const projects = getProjects();
        projects.unshift(project);

        if (!writeStorage(STORAGE.projects, projects)) return;

        activeProjectId = project.id;
        renderProjects();
        alert("Projeto criado com sucesso!");
    }

    function openProject(id) {
        const project = getProjects().find(
            item => item.id === id
        );

        if (!project) return;

        activeProjectId = project.id;

        const language = extensions[project.language]
            ? project.language
            : "html";

        $("language").value = language;
        setEditorLanguage(language);
        setCode(project.code || "");

        location.hash = "#editor";
        updatePreview();
        updateStatus("Projeto aberto: " + project.name);
    }

    function deleteProject(id) {
        if (!confirm("Deseja excluir este projeto?")) return;

        const projects = getProjects().filter(
            item => item.id !== id
        );

        if (!writeStorage(STORAGE.projects, projects)) return;

        if (activeProjectId === id) {
            activeProjectId = null;
        }

        renderProjects();
    }

    function renderProjects() {
        const container = $("projectList");
        if (!container) return;

        const projects = getProjects();
        container.innerHTML = "";

        if (!projects.length) {
            const empty = document.createElement("div");
            empty.className = "empty-state";
            empty.innerHTML = `
                <div>▤</div>
                <h3>Nenhum projeto criado</h3>
                <p>Seus projetos aparecerão aqui.</p>
            `;
            container.appendChild(empty);
            return;
        }

        projects.forEach(project => {
            const card = document.createElement("div");
            card.className = "tool-card";

            const heading = document.createElement("h3");
            heading.textContent = project.name;

            const description = document.createElement("p");
            description.textContent =
                "Linguagem: " + project.language.toUpperCase();

            const open = document.createElement("button");
            open.className = "primary-button small";
            open.textContent = "Abrir";
            open.addEventListener("click", () => openProject(project.id));

            const remove = document.createElement("button");
            remove.className = "secondary-button small";
            remove.textContent = "Excluir";
            remove.addEventListener("click", () => deleteProject(project.id));

            card.append(heading, description, open, remove);
            container.appendChild(card);
        });
    }

    /* ==========================================
       QR CODE
    ========================================== */

    function loadQRLibrary() {
        if (window.QRCode) return Promise.resolve();

        if (qrLibraryPromise) return qrLibraryPromise;

        qrLibraryPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");

            script.src =
                "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

            script.onload = () => {
                if (window.QRCode) resolve();
                else reject(new Error("Biblioteca QR Code indisponível."));
            };

            script.onerror = () => {
                qrLibraryPromise = null;
                reject(new Error("Não foi possível carregar o gerador de QR Code."));
            };

            document.head.appendChild(script);
        });

        return qrLibraryPromise;
    }

    async function generateQR() {
        const text = $("qrText").value.trim();
        const result = $("qrResult");

        if (!text) {
            alert("Digite um texto ou link primeiro.");
            return;
        }

        if (text.length > 2000) {
            alert("O conteúdo é muito grande. Use até 2000 caracteres.");
            return;
        }

        result.replaceChildren();
        result.textContent = "Gerando QR Code...";

        try {
            await loadQRLibrary();

            result.replaceChildren();

            const holder = document.createElement("div");
            holder.style.padding = "12px";
            holder.style.background = "white";
            holder.style.borderRadius = "10px";
            result.appendChild(holder);

            new QRCode(holder, {
                text,
                width: 200,
                height: 200,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.H
            });

            const download = document.createElement("button");
            download.className = "secondary-button";
            download.textContent = "Baixar QR Code";

            download.addEventListener("click", () => {
                const canvas = holder.querySelector("canvas");
                const image = holder.querySelector("img");

                let url;

                if (canvas) {
                    url = canvas.toDataURL("image/png");
                } else if (image && image.src) {
                    url = image.src;
                } else {
                    alert("O QR Code ainda está sendo preparado.");
                    return;
                }

                const link = document.createElement("a");
                link.href = url;
                link.download = "nexus-qrcode.png";
                link.click();
            });

            result.appendChild(download);

        } catch (error) {
            console.error(error);
            result.textContent =
                "Não foi possível gerar. Verifique sua conexão e tente novamente.";
        }
    }

    /* ==========================================
       SECURE PASSWORD GENERATOR
    ========================================== */

    function randomIndex(max) {
        if (!window.crypto || !crypto.getRandomValues) {
            throw new Error("Seu navegador não oferece geração criptográfica segura.");
        }

        const range = 0x100000000;
        const limit = Math.floor(range / max) * max;
        const values = new Uint32Array(1);

        let number;

        do {
            crypto.getRandomValues(values);
            number = values[0];
        } while (number >= limit);

        return number % max;
    }

    function generatePassword() {
        const length = Number($("passwordLength").value);

        if (!Number.isInteger(length) || length < 8 || length > 64) {
            alert("Escolha um comprimento entre 8 e 64 caracteres.");
            return;
        }

        const lower = "abcdefghijklmnopqrstuvwxyz";
        const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const numbers = "0123456789";
        const symbols = "!@#$%&*_-+=";

        let groups = [lower];

        if ($("includeUpper").checked) groups.push(upper);
        if ($("includeNumbers").checked) groups.push(numbers);
        if ($("includeSymbols").checked) groups.push(symbols);

        if (groups.length > length) {
            alert("O tamanho escolhido é muito pequeno para as opções.");
            return;
        }

        const all = groups.join("");
        const chars = [];

        groups.forEach(group => {
            chars.push(group[randomIndex(group.length)]);
        });

        while (chars.length < length) {
            chars.push(all[randomIndex(all.length)]);
        }

        for (let i = chars.length - 1; i > 0; i--) {
            const j = randomIndex(i + 1);
            [chars[i], chars[j]] = [chars[j], chars[i]];
        }

        $("passwordResult").value = chars.join("");
    }

    async function copyPassword() {
        const field = $("passwordResult");

        if (!field.value) {
            alert("Gere uma senha primeiro.");
            return;
        }

        try {
            await navigator.clipboard.writeText(field.value);
            alert("Senha copiada!");
        } catch (error) {
            field.select();

            const copied = document.execCommand("copy");

            if (copied) {
                alert("Senha copiada!");
            } else {
                alert("Não foi possível copiar automaticamente.");
            }
        }
    }

    /* ==========================================
       IMAGE CONVERTER
    ========================================== */

    function convertImage() {
        const input = $("imageInput");
        const format = $("imageFormat").value;
        const result = $("imageResult");

        const file = input.files[0];

        if (!file) {
            alert("Selecione uma imagem primeiro.");
            return;
        }

        if (!file.type.startsWith("image/")) {
            alert("Selecione um arquivo de imagem válido.");
            return;
        }

        if (file.size > 20 * 1024 * 1024) {
            alert("A imagem deve ter no máximo 20 MB.");
            return;
        }

        result.textContent = "Convertendo imagem...";

        const reader = new FileReader();

        reader.onerror = () => {
            result.textContent = "Não foi possível ler a imagem.";
        };

        reader.onload = () => {
            const image = new Image();

            image.onerror = () => {
                result.textContent = "Formato de imagem não suportado.";
            };

            image.onload = () => {
                const canvas = document.createElement("canvas");
                canvas.width = image.naturalWidth;
                canvas.height = image.naturalHeight;

                const context = canvas.getContext("2d");

                if (!context) {
                    result.textContent = "Não foi possível processar a imagem.";
                    return;
                }

                if (format === "image/jpeg") {
                    context.fillStyle = "#ffffff";
                    context.fillRect(0, 0, canvas.width, canvas.height);
                }

                context.drawImage(image, 0, 0);

                canvas.toBlob(blob => {
                    if (!blob) {
                        result.textContent = "Falha ao converter a imagem.";
                        return;
                    }

                    const extension = {
                        "image/png": "png",
                        "image/jpeg": "jpg",
                        "image/webp": "webp"
                    }[format];

                    const url = URL.createObjectURL(blob);

                    result.replaceChildren();

                    const message = document.createElement("p");
                    message.textContent =
                        "Conversão concluída: " +
                        canvas.width + " × " + canvas.height;

                    const download = document.createElement("a");
                    download.className = "primary-button";
                    download.href = url;
                    download.download = "nexus-convertido." + extension;
                    download.textContent = "Baixar imagem";

                    result.append(message, download);

                    download.addEventListener("click", () => {
                        setTimeout(() => URL.revokeObjectURL(url), 60000);
                    });

                }, format, format === "image/jpeg" || format === "image/webp" ? 0.92 : undefined);
            };

            image.src = reader.result;
        };

        reader.readAsDataURL(file);
    }

    /* ==========================================
       INITIALIZATION
    ========================================== */

    function initEvents() {

        $("language")?.addEventListener("change", changeLanguage);

        $("saveCode")?.addEventListener("click", saveCurrentCode);

        $("downloadCode")?.addEventListener("click", downloadCode);

        $("runCode")?.addEventListener("click", runCode);

        $("refreshPreview")?.addEventListener("click", updatePreview);

        $("generateQR")?.addEventListener("click", generateQR);

        $("generatePassword")?.addEventListener("click", generatePassword);

        $("copyPassword")?.addEventListener("click", copyPassword);

        $("convertImage")?.addEventListener("click", convertImage);

        $("newProject")?.addEventListener("click", createProject);

        $("language")?.addEventListener("change", () => {
            activeProjectId = null;
        });
    }

    function init() {
        initNavigation();
        initEvents();
        renderProjects();
        loadMonaco();
    }

    return { init };

})();

document.addEventListener("DOMContentLoaded", Nexus.init);
