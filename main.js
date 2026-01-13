const { app, BrowserWindow, BrowserView, ipcMain } = require('electron');
const path = require('path');

let mainWindow;
let facebookView = null;
let facebookLoaded = false;
let facebookVisible = false;

// ===============================
// JANELA PRINCIPAL
// ===============================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('resize', () => {
    if (facebookVisible) ajustarBounds();
  });
}

// ===============================
// FACEBOOK VIEW (ÚNICA)
// ===============================
function createFacebookView() {
  if (facebookView) return;

  facebookView = new BrowserView({
    webPreferences: {
      contextIsolation: true,
      sandbox: true
    }
  });

  facebookView.webContents.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
  );

  facebookView.webContents.on('did-finish-load', () => {
    facebookLoaded = true;
    console.log('[Facebook] carregado');
  });

  facebookView.webContents.loadURL('https://www.facebook.com');
}

// ===============================
// GARANTIR FACEBOOK PRONTO
// ===============================
async function ensureFacebookReady() {
  if (!facebookView) createFacebookView();

  if (!facebookLoaded) {
    await new Promise(resolve => {
      const i = setInterval(() => {
        if (facebookLoaded) {
          clearInterval(i);
          resolve();
        }
      }, 300);
    });
  }
}

// ===============================
// AJUSTAR BOUNDS
// ===============================
function ajustarBounds() {
  if (!mainWindow || !facebookView) return;

  const b = mainWindow.getBounds();
  facebookView.setBounds({
    x: 260,
    y: 56,
    width: b.width - 260,
    height: b.height - 56
  });
}

// ===============================
// TOGGLE FACEBOOK
// ===============================
ipcMain.handle('toggle-facebook-view', async () => {
  await ensureFacebookReady();

  if (!facebookVisible) {
    mainWindow.setBrowserView(facebookView);
    ajustarBounds();
    facebookVisible = true;
    mainWindow.webContents.send('facebook-view-shown');
    return true;
  } else {
    mainWindow.setBrowserView(null);
    facebookVisible = false;
    mainWindow.webContents.send('facebook-view-hidden');
    return false;
  }
});

ipcMain.handle('hide-facebook-view', () => {
  if (facebookVisible) {
    mainWindow.setBrowserView(null);
    facebookVisible = false;
    mainWindow.webContents.send('facebook-view-hidden');
  }
});

// ===============================
// BUSCAR GRUPOS (OK)
// ===============================
ipcMain.handle('buscar-grupos-facebook', async () => {
  await ensureFacebookReady();

  const wc = facebookView.webContents;
  await wc.loadURL('https://www.facebook.com/groups/joins/');
  await delay(5000);

  const grupos = await wc.executeJavaScript(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const map = new Map();
      let semNovos = 0;

      for (let i = 0; i < 40; i++) {
        document.querySelectorAll('a[href*="/groups/"]').forEach(a => {
          const href = a.href;
          let nome = a.innerText || '';

          if (!href || !nome) return;
          if (nome.toLowerCase() === 'seus grupos') return;

          const match = href.match(/facebook\\.com\\/groups\\/[^/?]+/);
          if (!match) return;

          if (
            href.includes('/posts/') ||
            href.includes('/permalink') ||
            href.includes('/discover') ||
            href.includes('/feed')
          ) return;

          nome = nome.split('\\n')[0]
            .replace(/Última atividade.*$/i, '')
            .replace(/Há .*$/i, '')
            .replace(/·.*$/i, '')
            .trim();

          if (nome.length < 3) return;

          const link = match[0];
          if (!map.has(link)) {
            map.set(link, { nome, link });
          }
        });

        const antes = map.size;
        window.scrollTo(0, document.body.scrollHeight);
        await sleep(1500);

        if (map.size === antes) {
          semNovos++;
          if (semNovos >= 5) break;
        } else {
          semNovos = 0;
        }
      }

      return Array.from(map.values());
    })();
  `);

  return JSON.parse(JSON.stringify(grupos));
});

// ===============================
// POSTAR EM GRUPO (NÚCLEO)
// ===============================
ipcMain.handle('postar-em-grupo', async (_, { link, texto }) => {
  await ensureFacebookReady();
  const wc = facebookView.webContents;

  await wc.loadURL(link);
  await delay(6000);

  await wc.executeJavaScript(`
    (async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));

      const abrirPost = document.querySelector('[role="button"][aria-label*="Criar"]');
      if (!abrirPost) throw 'Botão criar post não encontrado';
      abrirPost.click();

      await sleep(3000);

      const areaTexto = document.querySelector('[contenteditable="true"]');
      if (!areaTexto) throw 'Campo de texto não encontrado';

      areaTexto.focus();
      document.execCommand('insertText', false, ${JSON.stringify(texto)});

      await sleep(2000);

      const btnPublicar = [...document.querySelectorAll('[role="button"]')]
        .find(b => b.innerText.toLowerCase().includes('publicar'));

      if (!btnPublicar) throw 'Botão publicar não encontrado';

      btnPublicar.click();
      await sleep(4000);
    })();
  `);

  return true;
});

// ===============================
// POSTAGEM EM LOTE (NOVO)
// ===============================
ipcMain.handle('iniciar-postagem-grupos', async (event, { grupos, texto, intervalo }) => {
  let sucesso = 0;
  let errosSeguidos = 0;

  for (let i = 0; i < grupos.length; i++) {
    const grupo = grupos[i];

    try {
      await ipcMain.handlers['postar-em-grupo'](null, {
        link: grupo.link,
        texto
      });

      sucesso++;
      errosSeguidos = 0;

      event.sender.send('postagem-status', {
        status: 'sucesso',
        grupo: grupo.nome,
        atual: i + 1,
        total: grupos.length
      });

    } catch (err) {
      errosSeguidos++;

      event.sender.send('postagem-status', {
        status: 'erro',
        grupo: grupo.nome,
        atual: i + 1,
        total: grupos.length
      });

      if (errosSeguidos >= 3) {
        throw new Error('3 erros seguidos. Processo interrompido.');
      }
    }

    // Delay humano ±2s
    const variacao = Math.floor(Math.random() * 5) - 2;
    const espera = Math.max(3000, (intervalo * 1000) + variacao * 1000);
    await delay(espera);
  }

  return { sucesso, total: grupos.length };
});

// ===============================
// CONTROLES DA JANELA
// ===============================
ipcMain.handle('minimize-window', () => mainWindow.minimize());
ipcMain.handle('maximize-window', () =>
  mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize()
);
ipcMain.handle('close-window', () => mainWindow.close());

// ===============================
function delay(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ===============================
app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
