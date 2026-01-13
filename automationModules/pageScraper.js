// automationModules/pageScraper.js
const { executeJavaScriptInBrowserView, wait } = require('../browserViewAutomation');

const MAX_SCROLL_ATTEMPTS = 50;
const SCROLL_IDLE_THRESHOLD = 8;

/**
 * Obtém a contagem precisa de páginas na página, aplicando filtros.
 * @returns {Promise<number>} O número de páginas válidas encontradas.
 */
async function getAccuratePageCount() {
  return await executeJavaScriptInBrowserView(`
    (() => {
      const paginasValidas = [];
      const visitedLinks = new Set();

      // Seletores para páginas que você administra
      const selectors = [
        'a[href*="/pages/"][role="link"]',
        'a[href*="/pages/"]',
        'a[href*="facebook.com/"][role="link"]' // Páginas podem ter URLs diretas
      ];

      let allPageLinks = [];
      selectors.forEach(selector => {
        const links = document.querySelectorAll(selector);
        allPageLinks = [...allPageLinks, ...Array.from(links)];
      });

      allPageLinks.forEach((linkElement) => {
        const href = linkElement.getAttribute('href');
        if (href && 
            (href.includes('/pages/') || 
             (href.includes('facebook.com/') && !href.includes('/groups/') && !href.includes('/profile.php'))) &&
            !href.includes('/create') &&
            !href.includes('/discover') &&
            !href.includes('/insights') &&
            !href.includes('/settings')
           ) {
          let nome = '';
          const nameSelectors = [
            'span[dir="auto"]',
            'span[style*="font-weight: 600"]',
            'span[style*="font-weight: 700"]',
            'span',
            'strong',
            'h3',
            'h4'
          ];

          for (const nameSelector of nameSelectors) {
            const textElement = linkElement.querySelector(nameSelector);
            if (textElement && textElement.innerText.trim()) {
              nome = textElement.innerText.trim();
              break;
            }
          }

          if (!nome) {
            nome = linkElement.innerText.trim();
          }

          nome = nome.split(' · ')[0];
          nome = nome.replace(/\\n/g, ' ').replace(/\\s\\s+/g, ' ').trim();

          // Filtros para páginas
          const lowerCaseNome = nome.toLowerCase();
          if (lowerCaseNome === 'criar página' || 
              lowerCaseNome === 'ver página' || 
              lowerCaseNome === 'configurações' ||
              lowerCaseNome === 'insights' ||
              lowerCaseNome.startsWith('não lida') ||
              lowerCaseNome.includes('publicidade') ||
              nome.length < 3
             ) {
            return;
          }

          if (nome && !visitedLinks.has(href)) {
            paginasValidas.push({
              nome: nome,
              link: href.startsWith('http') ? href : 'https://www.facebook.com' + href
            });
            visitedLinks.add(href);
          }
        }
      });

      return paginasValidas.length;
    })();
  `);
}

/**
 * Automatiza a busca e extração de páginas do Facebook que você administra.
 * @param {object} config - Objeto de configuração.
 * @param {object} sender - O objeto sender do IPC para enviar atualizações de progresso.
 * @returns {Promise<Array<object>>} Uma lista de objetos de página com nome e link.
 */
async function automatePageScraping(config, sender) {
  sender.send('update-progress', { message: 'Iniciando busca de páginas...', toolName: 'Buscar Páginas' });
  console.log('=== INICIANDO BUSCA DE PÁGINAS ===');

  try {
    // 1. Navegar para a página de gerenciamento de páginas
    const pagesUrl = 'https://www.facebook.com/pages/';
    await executeJavaScriptInBrowserView(`window.location.href = '${pagesUrl}'`);
    console.log(`[BrowserView Nav] Navegando para: ${pagesUrl}`);
    await wait(5000);

    // 2. Aguardar carregamento
    console.log(`[BrowserView Wait] Aguardando carregamento da página...`);
    await wait(5000);

    // 3. Estratégias de rolagem para páginas
    const scrollStrategies = [
      'div[role="main"]',
      'div[role="list"]',
      'body'
    ];

    let scrollElementSelector = 'body'; // Default para páginas
    for (const strategy of scrollStrategies) {
      const elementExists = await executeJavaScriptInBrowserView(`!!document.querySelector('${strategy}')`);
      if (elementExists) {
        scrollElementSelector = strategy;
        console.log(`Usando estratégia de rolagem para páginas: ${strategy}`);
        break;
      }
    }

    let previousPageCount = 0;
    let idleScrollCount = 0;
    let totalScrollAttempts = 0;

    while (totalScrollAttempts < MAX_SCROLL_ATTEMPTS) {
      totalScrollAttempts++;
      sender.send('update-progress', { 
        message: `Rolagem ${totalScrollAttempts}/${MAX_SCROLL_ATTEMPTS}...`, 
        toolName: 'Buscar Páginas' 
      });

      await wait(1000);

      // Rolar a página
      await executeJavaScriptInBrowserView(`
        (() => {
          const element = document.querySelector('${scrollElementSelector}');
          if (element && element !== document.body) {
            element.scrollTop = element.scrollHeight;
          } else {
            window.scrollTo(0, document.documentElement.scrollHeight);
          }
        })();
      `);

      await wait(2500);

      const newPageCount = await getAccuratePageCount();
      console.log(`Rolagem ${totalScrollAttempts}/${MAX_SCROLL_ATTEMPTS}. Páginas encontradas: ${newPageCount}`);
      sender.send('update-progress', { 
        message: `Rolagem ${totalScrollAttempts}/${MAX_SCROLL_ATTEMPTS}. Páginas: ${newPageCount}`, 
        toolName: 'Buscar Páginas' 
      });

      if (newPageCount > previousPageCount) {
        previousPageCount = newPageCount;
        idleScrollCount = 0;
      } else {
        idleScrollCount++;
        console.log(`Contagem de páginas não mudou. Inatividade: ${idleScrollCount}/${SCROLL_IDLE_THRESHOLD}`);
      }

      if (idleScrollCount >= SCROLL_IDLE_THRESHOLD) {
        console.log(`✅ Busca de páginas concluída! Páginas encontradas: ${newPageCount}`);
        break;
      }
    }

    // 4. Extrair todas as páginas
    const paginas = await executeJavaScriptInBrowserView(`
      (() => {
        const paginasEncontradas = [];
        const visitedLinks = new Set();

        const selectors = [
          'a[href*="/pages/"][role="link"]',
          'a[href*="/pages/"]',
          'a[href*="facebook.com/"][role="link"]'
        ];

        let allPageLinks = [];
        selectors.forEach(selector => {
          const links = document.querySelectorAll(selector);
          allPageLinks = [...allPageLinks, ...Array.from(links)];
        });

        const uniqueAndFilteredLinks = [];
        allPageLinks.forEach(linkElement => {
          const href = linkElement.getAttribute('href');
          if (href && 
              (href.includes('/pages/') || 
               (href.includes('facebook.com/') && !href.includes('/groups/') && !href.includes('/profile.php'))) &&
              !href.includes('/create') &&
              !href.includes('/discover') &&
              !href.includes('/insights') &&
              !href.includes('/settings') &&
              !visitedLinks.has(href)
             ) {
            uniqueAndFilteredLinks.push(linkElement);
            visitedLinks.add(href);
          }
        });

        uniqueAndFilteredLinks.forEach((linkElement) => {
          const href = linkElement.getAttribute('href');
          let nome = '';
          const nameSelectors = [
            'span[dir="auto"]',
            'span[style*="font-weight: 600"]',
            'span[style*="font-weight: 700"]',
            'span',
            'strong',
            'h3',
            'h4'
          ];

          for (const nameSelector of nameSelectors) {
            const textElement = linkElement.querySelector(nameSelector);
            if (textElement && textElement.innerText.trim()) {
              nome = textElement.innerText.trim();
              break;
            }
          }

          if (!nome) {
            nome = linkElement.innerText.trim();
          }

          nome = nome.split(' · ')[0];
          nome = nome.replace(/\\n/g, ' ').replace(/\\s\\s+/g, ' ').trim();

          const lowerCaseNome = nome.toLowerCase();
          if (lowerCaseNome === 'criar página' || 
              lowerCaseNome === 'ver página' || 
              lowerCaseNome === 'configurações' ||
              lowerCaseNome === 'insights' ||
              lowerCaseNome.startsWith('não lida') ||
              lowerCaseNome.includes('publicidade') ||
              nome.length < 3
             ) {
            return;
          }

          if (nome) {
            paginasEncontradas.push({
              nome: nome,
              link: href.startsWith('http') ? href : 'https://www.facebook.com' + href,
              tipo: 'pagina' // Identificador para diferenciar de grupos
            });
          }
        });

        return paginasEncontradas;
      })();
    `);

    console.log(`Páginas encontradas: ${paginas.length}`);
    sender.send('update-progress', { 
      message: `Busca de páginas concluída. Total: ${paginas.length}`, 
      toolName: 'Buscar Páginas' 
    });

    return paginas;
  } catch (error) {
    console.error('Erro na busca de páginas:', error);
    sender.send('posting-error', 'Erro na busca de páginas: ' + error.message, 'Buscar Páginas');
    return [];
  }
}

module.exports = {
  automatePageScraping
};
