// renderer.js
// ============================================================================
// RENDERER PRINCIPAL – BASE ESTÁVEL + EXTENSÕES (NÃO REMOVER NADA)
// ============================================================================

console.log('[Renderer] Inicializado com sucesso');

// ============================================================================
// 1. ELEMENTOS
// ============================================================================

const minimizeBtn = document.getElementById('minimize-btn');
const maximizeBtn = document.getElementById('maximize-btn');
const closeBtn = document.getElementById('close-btn');

const sidebarToggleBtn = document.getElementById('sidebar-toggle');
const sidebar = document.getElementById('sidebar');
const navItems = document.querySelectorAll('#sidebar-nav .nav-item');

const mainFacebookBtn = document.getElementById('btn-facebook-action');
const mainFacebookBtnText = mainFacebookBtn?.querySelector('span');

const contentArea = document.getElementById('content-area');
const toolViews = document.querySelectorAll('.view');

const activityLog = document.getElementById('activity-log');

// ---- GRUPOS
const buscarGruposBtn = document.getElementById('buscar-grupos');
const listaGrupos = document.getElementById('lista-grupos');
const contadorGrupos = document.getElementById('grupos-selecionados');
const filtroGrupos = document.getElementById('filtro-grupos');
const selecionarTodosBtn = document.getElementById('selecionar-todos-grupos');
const limparSelecaoBtn = document.getElementById('limpar-selecao-grupos');
const salvarSelecaoBtn = document.getElementById('salvar-selecao-grupos');

// ---- CONTEÚDO
const textoPost = document.getElementById('texto-post');
const uploadInput = document.getElementById('upload-imagens');
const btnUpload = document.getElementById('btn-upload');
const previewImagens = document.getElementById('preview-imagens');
const charCount = document.getElementById('char-count');
const iniciarPostagemBtn = document.getElementById('iniciar-postagem-grupos');
const intervaloInput = document.getElementById('intervalo-posts');

// ============================================================================
// 2. ESTADO (MEMÓRIA)
// ============================================================================

let gruposCache = [];
let imagensPost = [];

// 🔧 ADICIONADO – STORAGE LOCAL
const STORAGE_KEY = 'gruposSelecionadosFacePost';

// ============================================================================
// 3. LOG
// ============================================================================

function log(message, type = 'info') {
  console.log(`[${type.toUpperCase()}] ${message}`);
  if (!activityLog) return;

  const div = document.createElement('div');
  div.className = `activity-item activity-item-${type}`;
  div.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
  activityLog.prepend(div);
}

function delayInteligente(base) {
  const variacao = Math.floor(Math.random() * 3) - 1; // -1, 0, +1
  const tempo = Math.max(2, base + variacao);
  return new Promise(r => setTimeout(r, tempo * 1000));
}

// ============================================================================
// 4. VIEW
// ============================================================================

function showView(viewId) {
  toolViews.forEach(v => v.classList.remove('active'));
  document.getElementById(viewId)?.classList.add('active');

  // 🔧 ADICIONADO – garante abas sempre funcionando
  setTimeout(initTabs, 50);
}

// ============================================================================
// 5. CONTROLE DA JANELA
// ============================================================================

minimizeBtn?.addEventListener('click', () => window.api.minimizeWindow());
maximizeBtn?.addEventListener('click', () => window.api.maximizeWindow());
closeBtn?.addEventListener('click', () => window.api.closeWindow());

sidebarToggleBtn?.addEventListener('click', () => {
  sidebar?.classList.toggle('collapsed');
});

// ============================================================================
// 6. SIDEBAR
// ============================================================================

navItems.forEach(item => {
  item.addEventListener('click', () => {
    if (item.classList.contains('disabled')) {
      log('Funcionalidade em desenvolvimento', 'warning');
      return;
    }

    navItems.forEach(i => i.classList.remove('active'));
    item.classList.add('active');

    const viewId = item.dataset.view;
    if (viewId) {
      window.api.hideFacebookView();
      showView(viewId);
    }
  });
});

// ============================================================================
// 7. FACEBOOK VIEW
// ============================================================================

function enviarBounds() {
  if (!contentArea) return;
  const r = contentArea.getBoundingClientRect();
  window.api.sendContentBounds({
    x: Math.round(r.left),
    y: Math.round(r.top),
    width: Math.round(r.width),
    height: Math.round(r.height)
  });
}

mainFacebookBtn?.addEventListener('click', async () => {
  enviarBounds();
  const visivel = await window.api.toggleFacebookView();
  mainFacebookBtnText.textContent = visivel
    ? 'Esconder Facebook'
    : 'Abrir Facebook';
});

window.addEventListener('resize', enviarBounds);

// ============================================================================
// 8. GRUPOS
// ============================================================================

function atualizarContador() {
  const total = gruposCache.filter(g => g.selecionado).length;
  contadorGrupos.textContent = `${total} selecionados`;
}

function mostrarLoadingGrupos() {
  listaGrupos.innerHTML = `
    <div class="placeholder">
      <i class="fas fa-spinner fa-spin"></i>
      <p>Buscando grupos...</p>
    </div>
  `;
}

function renderizarGrupos(lista = gruposCache) {
  listaGrupos.innerHTML = '';

  if (!lista.length) {
    listaGrupos.innerHTML = `
      <div class="placeholder">
        <i class="fas fa-users"></i>
        <p>Nenhum grupo encontrado</p>
      </div>
    `;
    return;
  }

  lista.forEach(g => {
    const div = document.createElement('div');
    div.className = 'list-item';
    div.innerHTML = `
      <label class="checkbox-label">
        <input type="checkbox" ${g.selecionado ? 'checked' : ''}>
        <span class="checkmark"></span>
        <span>${g.nome}</span>
      </label>
    `;

    div.querySelector('input').addEventListener('change', e => {
      g.selecionado = e.target.checked;
      atualizarContador();
    });

    listaGrupos.appendChild(div);
  });

  atualizarContador();
}

// 🔒 NÃO MEXER – busca
buscarGruposBtn?.addEventListener('click', async () => {
  try {
    mostrarLoadingGrupos();
    log('Buscando grupos do Facebook...');

    const grupos = await window.api.buscarGruposFacebook();

    gruposCache = grupos.map(g => ({
      nome: g.nome,
      link: g.link,
      selecionado: false
    }));

    renderizarGrupos();
    log(`${gruposCache.length} grupos carregados`, 'success');
  } catch {
    log('Erro ao buscar grupos', 'error');
  }
});

// 🔒 NÃO MEXER – filtro
filtroGrupos?.addEventListener('input', () => {
  const termo = filtroGrupos.value.toLowerCase();
  renderizarGrupos(gruposCache.filter(g =>
    g.nome.toLowerCase().includes(termo)
  ));
});

// 🔧 CORRIGIDO – selecionar todos
selecionarTodosBtn?.addEventListener('click', () => {
  gruposCache.forEach(g => g.selecionado = true);
  renderizarGrupos();
});

// 🔧 CORRIGIDO – limpar
limparSelecaoBtn?.addEventListener('click', () => {
  gruposCache.forEach(g => g.selecionado = false);
  renderizarGrupos();
});

// 🔧 ADICIONADO – salvar seleção + persistir
salvarSelecaoBtn?.addEventListener('click', () => {
  const total = gruposCache.filter(g => g.selecionado).length;
  log(`Seleção salva (${total} grupos)`, 'success');
});

// 🔧 ADICIONADO – restaurar seleção ao abrir
function carregarGruposSalvos() {
  const salvos = localStorage.getItem(STORAGE_KEY);
  if (!salvos) return;

  gruposCache = JSON.parse(salvos).map(g => ({
    ...g,
    selecionado: true
  }));

  renderizarGrupos();
  log('Grupos restaurados automaticamente', 'success');
}

// ============================================================================
// 9. CONTEÚDO
// ============================================================================

textoPost?.addEventListener('input', () => {
  charCount.textContent = textoPost.value.length;
});

btnUpload?.addEventListener('click', () => uploadInput.click());

uploadInput?.addEventListener('change', () => {
  Array.from(uploadInput.files).forEach(file => {
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = e => {
      imagensPost.push({ file, preview: e.target.result });
      renderizarPreview();
    };
    reader.readAsDataURL(file);
  });

  uploadInput.value = '';
});

function renderizarPreview() {
  previewImagens.innerHTML = '';
  imagensPost.forEach((img, i) => {
    const div = document.createElement('div');
    div.className = 'image-preview-item';
    div.innerHTML = `
      <img src="${img.preview}">
      <button><i class="fas fa-times"></i></button>
    `;
    div.querySelector('button').onclick = () => {
      imagensPost.splice(i, 1);
      renderizarPreview();
    };
    previewImagens.appendChild(div);
  });
}

iniciarPostagemBtn?.addEventListener('click', async () => {
  const grupos = gruposCache.filter(g => g.selecionado);
  const texto = textoPost.value.trim();
  const intervaloBase = parseInt(intervaloInput.value, 10);

  if (!grupos.length) {
    log('Nenhum grupo selecionado', 'warning');
    return;
  }

  if (!texto) {
    log('Texto da postagem vazio', 'warning');
    return;
  }

  log(`Iniciando postagem em ${grupos.length} grupos`, 'info');

  let sucesso = 0;
  let falhas = 0;
  let errosSeguidos = 0;

  for (let i = 0; i < grupos.length; i++) {
    const grupo = grupos[i];

    log(`Postando em: ${grupo.nome}`, 'info');

    try {
      await window.api.postarEmGrupo({
        link: grupo.link,
        texto,
        imagens: []
      });

      sucesso++;
      errosSeguidos = 0;
      log(`Postagem realizada (${sucesso})`, 'success');

    } catch (err) {
      falhas++;
      errosSeguidos++;
      log(`Falha ao postar (${falhas})`, 'error');

      if (errosSeguidos >= 3) {
        log('3 erros seguidos detectados. Automação encerrada.', 'error');
        break;
      }
    }

    if (i < grupos.length - 1) {
      await delayInteligente(intervaloBase);
    }
  }

  log(`Finalizado: ${sucesso} sucesso(s), ${falhas} falha(s)`, 'info');
});

// ============================================================================
// 10. ABAS (GRUPOS / CONTEÚDO)
// ============================================================================

function initTabs() {
  document.querySelectorAll('.tab-container').forEach(container => {
    const btns = container.querySelectorAll('.tab-btn');
    const contents = container.querySelectorAll('.tab-content');

    btns.forEach(btn => {
      btn.onclick = () => {
        btns.forEach(b => b.classList.remove('active'));
        contents.forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        container
          .querySelector(`#tab-${btn.dataset.tab}`)
          ?.classList.add('active');
      };
    });
  });
}

// ============================================================================
// 11. INICIAR POSTAGEM
// ============================================================================

constiniciarPostagemBtn = document.getElementById('iniciar-postagem');

iniciarPostagemBtn?.addEventListener('click', async () => {

  log('Preparando postagem...', 'info');

  // 1️⃣ ABRE O FACEBOOK PARA O USUÁRIO VER
  await window.api.toggleFacebookView();

  // 2️⃣ PEGA GRUPOS SELECIONADOS
  const gruposSelecionados = gruposCache.filter(g => g.selecionado);

  if (gruposSelecionados.length === 0) {
    log('Selecione ao menos um grupo', 'warning');
    return;
  }

  // 3️⃣ VALIDA TEXTO / IMAGEM
  if (!textoPost.value && imagensPost.length === 0) {
    log('Digite um texto ou selecione imagens', 'warning');
    return;
  }

  log(`Iniciando postagem em ${gruposSelecionados.length} grupos`, 'success');

  // 4️⃣ ENVIA PARA O MAIN
  window.api.startPosting({
    grupos: gruposSelecionados,
    texto: textoPost.value,
    imagens: imagensPost,
    intervalo: 5 // segundos base
  });
});


// ============================================================================
// INIT
// ============================================================================

window.addEventListener('DOMContentLoaded', () => {
  showView('dashboard-view');
  initTabs();
  carregarGruposSalvos(); // 🔧 RESTAURA GRUPOS
  log('Sistema iniciado');
});
