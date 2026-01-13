const { BrowserView } = require('electron');
let currentFacebookView = null;

function setFacebookView(fbView) {
  currentFacebookView = fbView;
}

// NOVO: Função para executar JavaScript diretamente no BrowserView
async function executeJavaScriptInBrowserView(jsCode) {
  if (!currentFacebookView) throw new Error('Facebook BrowserView não está definido para executar JavaScript.');
  return await currentFacebookView.webContents.executeJavaScript(jsCode);
}

async function navigateBrowserViewTo(url) {
  if (!currentFacebookView) throw new Error('Facebook BrowserView não está definido.');
  console.log(`[BrowserView Nav] Navegando para: ${url}`);
  await currentFacebookView.webContents.loadURL(url, { waitUntil: 'domcontentloaded' });
  await new Promise(resolve => setTimeout(resolve, 3000));
  console.log(`[BrowserView Nav] Navegação para ${url} concluída.`);
}

async function waitForSelectorInBrowserView(selector, timeout = 30000) {
  if (!currentFacebookView) throw new Error('Facebook BrowserView não está definido.');
  console.log(`[BrowserView Wait] Aguardando seletor: ${selector}`);
  try {
    await currentFacebookView.webContents.executeJavaScript(`
      new Promise((resolve, reject) => {
        const startTime = Date.now();
        const interval = setInterval(() => {
          if (document.querySelector('${selector}')) {
            clearInterval(interval);
            resolve();
          }
          if (Date.now() - startTime > ${timeout}) {
            clearInterval(interval);
            reject(new Error('Timeout esperando seletor: ${selector}'));
          }
        }, 500);
      });
    `);
    console.log(`[BrowserView Wait] Seletor ${selector} encontrado.`);
  } catch (error) {
    console.error(`[BrowserView Wait] Erro ao esperar seletor ${selector} no BrowserView:`, error.message);
    throw error;
  }
}

async function typeTextInBrowserView(selector, text) {
  if (!currentFacebookView) throw new Error('Facebook BrowserView não está definido.');
  console.log(`[BrowserView Type] Digitando em ${selector}: "${text.substring(0, 30)}..."`);
  await currentFacebookView.webContents.executeJavaScript(`
    (() => {
      const element = document.querySelector('${selector}');
      if (element) {
        if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
          element.focus();
          element.value = \`${text.replace(/`/g, "\\`")}\`;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } 
        else if (element.contentEditable === 'true') {
          element.focus();
          element.innerText = \`${text.replace(/`/g, "\\`")}\`;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          throw new Error('Elemento não é um campo de texto editável: ${selector}');
        }
      } else {
        throw new Error('Elemento para digitar não encontrado: ${selector}');
      }
    })();
  `);
  await new Promise(resolve => setTimeout(resolve, 500));
}

async function clickElementInBrowserView(selector) {
  if (!currentFacebookView) throw new Error('Facebook BrowserView não está definido.');
  console.log(`[BrowserView Click] Clicando em: ${selector}`);
  await currentFacebookView.webContents.executeJavaScript(`
    (() => {
      const element = document.querySelector('${selector}');
      if (element) {
        element.click();
      } else {
        throw new Error('Elemento para clicar não encontrado: ${selector}');
      }
    })();
  `);
  await new Promise(resolve => setTimeout(resolve, 1000));
}

async function wait(ms) {
  console.log(`[Wait] Aguardando ${ms / 1000} segundos...`);
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function checkLoginStatusInBrowserView() {
  if (!currentFacebookView) throw new Error('Facebook BrowserView não está definido.');
  return await currentFacebookView.webContents.executeJavaScript(`
    (() => {
      const loginForm = document.querySelector('#loginform, #email, #pass, input[name="email"], input[name="pass"]');
      const loggedInElements = document.querySelector('[role="banner"], [role="navigation"], [role="feed"], div[aria-label="Página inicial"], a[aria-label="Facebook"]');
      return !loginForm && !!loggedInElements;
    })();
  `);
}

module.exports = {
  setFacebookView,
  executeJavaScriptInBrowserView, // EXPORTADO AQUI
  navigateBrowserViewTo,
  waitForSelectorInBrowserView,
  typeTextInBrowserView,
  clickElementInBrowserView,
  wait,
  checkLoginStatusInBrowserView
};
