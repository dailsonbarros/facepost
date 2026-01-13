// automationModules/groupScraper.js
const { executeJavaScriptInBrowserView, wait } = require('../browserViewAutomation');

const MAX_SCROLL_ATTEMPTS = 70; // Aumentado para garantir mais rolagem (era 30)
const SCROLL_IDLE_THRESHOLD = 10; // Número de vezes que a contagem de grupos não muda antes de parar a rolagem (era 5)

/**
 * Obtém a contagem precisa de grupos na página, aplicando os mesmos filtros de nome e link que a extração final.
 * Isso garante que a contagem durante a rolagem seja consistente com o que será extraído.
 * @returns {Promise<number>} O número de grupos válidos encontrados.
 */
async function getAccurateGroupCount() {
  return await executeJavaScriptInBrowserView(`
    (() => {
      const gruposValidos = []; // Usaremos esta array para a contagem final
      const visitedLinks = new Set(); // Para deduplicar por href

      const selectors = [
        'a[href*="/groups/"][role="link"]',
        'a[href*="/groups/"][tabindex="0"]',
        'a[href*="/groups/"]'
      ];
      let allGroupLinks = [];
      selectors.forEach(selector => {
        const links = document.querySelectorAll(selector);
        allGroupLinks = [...allGroupLinks, ...Array.from(links)];
      });

      allGroupLinks.forEach((linkElement) => {
        const href = linkElement.getAttribute('href');
        if (href && href.includes('/groups/') &&
            !href.includes('/discover') &&
            !href.includes('/create') &&
            !href.includes('/join') &&
            !href.endsWith('/groups/feed/') &&
            !href.endsWith('/groups/joins/')
           ) {
          let nome = '';
          const nameSelectors = [
            'span[dir="auto"]',
            'span[style*="font-weight: 600"]',
            'span[style*="font-weight: 700"]',
            'span',
            'strong'
          ];
          for (const nameSelector of nameSelectors) {
            const textElement = linkElement.querySelector(nameSelector);
            if (textElement && textElement.innerText.trim()) {
              nome = textElement.innerText.trim();
              break;
            }
          }
          if (! nome) {
            nome = linkElement.innerText.trim();
          }
          nome = nome.split(' · ')[0]; // Remove " · Visitado pela última vez..."
          nome = nome.replace(/\\n/g, ' ').replace(/\\s\\s+/g, ' ').trim();

          // Aplicar os mesmos filtros de nome que na extração final
          const lowerCaseNome = nome.toLowerCase();
          if (lowerCaseNome === 'criar novo grupo' || 
              lowerCaseNome === 'ver grupo' || 
              lowerCaseNome === 'seu feed' ||
              lowerCaseNome.startsWith('não lida') 
             ) {
            return; // Ignora este link, não é um grupo real para extrair
          }

          if (nome && nome.length > 3 && ! visitedLinks.has(href)) {
            gruposValidos.push({
              nome: nome,
              link: href.startsWith('http') ? href : 'https://www.facebook.com' + href
            });
            visitedLinks.add(href);
          }
        }
      });
      return gruposValidos.length; // Retorna a contagem de grupos filtrados e válidos
    })();
  `);
}

/**
 * Automatiza a busca e extração de grupos do Facebook.
 * @param {object} config - Objeto de configuração (atualmente não usado, mas pode ser expandido).
 * @param {object} sender - O objeto sender do IPC para enviar atualizações de progresso.
 * @returns {Promise<Array<object>>} Uma lista de objetos de grupo com nome e link.
 */
async function automateGroupScraping(config, sender) {
  sender.send('update-progress', { message: 'Iniciando busca de grupos...', toolName: 'Buscar Grupos' });
  console.log('=== INICIANDO BUSCA DE GRUPOS ===');

  try {
    // 1. Navegar para a página de grupos
    const groupsUrl = 'https://www.facebook.com/groups/joins/';
    await executeJavaScriptInBrowserView(`window.location.href = '${groupsUrl}'`);
    console.log(`[BrowserView Nav] Navegando para: ${groupsUrl}`);
    await new Promise(resolve => setTimeout(resolve, 5000)); // Aumentado para 5 segundos (era 3s)
    console.log(`[BrowserView Nav] Navegação para ${groupsUrl} concluída.`);

    // 2. Aguardar o carregamento inicial da lista de grupos
    // Usamos um seletor mais robusto que engloba os itens da lista
    const listSelector = 'div[role="list"]';
    console.log(`[BrowserView Wait] Aguardando seletor: ${listSelector}`);
    await executeJavaScriptInBrowserView(`
      new Promise(resolve => {
        const checkElement = () => {
          if (document.querySelector('${listSelector}')) {
            resolve(true);
          } else {
            setTimeout(checkElement, 500);
          }
        };
        checkElement();
      })
    `, { timeout: 45000 }); // Aumentar timeout para 45 segundos (era 30s)
    console.log(`[BrowserView Wait] Seletor ${listSelector} encontrado.`);
    await wait(5000); // Espera adicional para renderização completa (era 3s)

    // 3. Estratégias de rolagem
    const scrollStrategies = [
      'div[role="list"]', // O seletor que você identificou
      'div[role="main"]',
      'body'
    ];
    let scrollElementSelector = null;

    for (const strategy of scrollStrategies) {
      const elementExists = await executeJavaScriptInBrowserView(`!!document.querySelector('${strategy}')`);
      if (elementExists) {
        scrollElementSelector = strategy;
        console.log(`Tentando estratégia de rolagem: ${strategy}`);
        break;
      }
    }

    if (!scrollElementSelector) {
      console.warn('Nenhum elemento de rolagem adequado encontrado. Tentando rolar o body.');
      scrollElementSelector = 'body'; // Fallback para o body
    }

    let previousGroupCount = 0;
    let idleScrollCount = 0;
    let totalScrollAttempts = 0;

    while (totalScrollAttempts < MAX_SCROLL_ATTEMPTS) {
      totalScrollAttempts++;
      sender.send('update-progress', { message: `Rolagem ${totalScrollAttempts}/${MAX_SCROLL_ATTEMPTS}...`, toolName: 'Buscar Grupos' });
      console.log(`[Wait] Aguardando 1 segundos antes da rolagem...`);
      await wait(1000); // Espera antes de cada rolagem

      const scrollResult = await executeJavaScriptInBrowserView(`
        (() => {
          const element = document.querySelector('${scrollElementSelector}');
          let scrolledToBottom = false;
          let currentScrollHeight = 0;
          let currentScrollTop = 0;
          let clientHeight = 0;

          if (element && element !== document.body) {
            currentScrollHeight = element.scrollHeight;
            currentScrollTop = element.scrollTop;
            clientHeight = element.clientHeight;
            element.scrollTop = currentScrollHeight; // Rola para o final
            scrolledToBottom = (currentScrollTop + clientHeight >= currentScrollHeight - 5); // Adiciona uma pequena margem
          } else { // Rolando o body/window
            currentScrollHeight = document.documentElement.scrollHeight;
            currentScrollTop = window.scrollY;
            clientHeight = window.innerHeight;
            window.scrollTo(0, currentScrollHeight); // Rola para o final da página
            scrolledToBottom = (currentScrollTop + clientHeight >= currentScrollHeight - 5); // Adiciona uma pequena margem
          }
          return { scrolledToBottom, currentScrollHeight, currentScrollTop, clientHeight };
        })();
      `);

      // Pequena espera após a rolagem para o conteúdo carregar
      console.log(`[Wait] Aguardando 2.5 segundos após a rolagem para o conteúdo carregar...`); // Aumentado para 2.5s (era 1.5s)
      await wait(2500);

      const newGroupCount = await getAccurateGroupCount();
      console.log(`Rolagem ${totalScrollAttempts}/${MAX_SCROLL_ATTEMPTS}. Grupos encontrados: ${newGroupCount}`);
      sender.send('update-progress', { message: `Rolagem ${totalScrollAttempts}/${MAX_SCROLL_ATTEMPTS}. Grupos: ${newGroupCount}`, toolName: 'Buscar Grupos' });

      if (newGroupCount > previousGroupCount) {
        previousGroupCount = newGroupCount;
        idleScrollCount = 0; // Resetar contador de inatividade
      } else {
        idleScrollCount++;
        console.log(`Contagem de grupos não mudou. Inatividade: ${idleScrollCount}/${SCROLL_IDLE_THRESHOLD}`);
      }

      if (scrollResult.scrolledToBottom && idleScrollCount >= SCROLL_IDLE_THRESHOLD) {
        console.log(`✅ Estratégia ${scrollElementSelector} funcionou! Grupos encontrados: ${newGroupCount}`);
        break; // Parar se chegou ao final e não há novos grupos
      }
    }

    console.log('Iniciando extração de grupos...');
    // 4. Extrair todos os grupos visíveis após a rolagem
    const grupos = await executeJavaScriptInBrowserView(`
      (() => {
        const gruposEncontrados = [];
        const visitedLinks = new Set(); // Para deduplicar por href no resultado final

        const selectors = [
          'a[href*="/groups/"][role="link"]',
          'a[href*="/groups/"][tabindex="0"]',
          'a[href*="/groups/"]'
        ];
        let allGroupLinks = [];
        selectors.forEach(selector => {
          const links = document.querySelectorAll(selector);
          allGroupLinks = [...allGroupLinks, ...Array.from(links)];
        });

        // Filtrar e deduplicar links antes de extrair detalhes
        const uniqueAndFilteredLinks = [];
        allGroupLinks.forEach(linkElement => {
          const href = linkElement.getAttribute('href');
          if (href && href.includes('/groups/') &&
              !href.includes('/discover') &&
              !href.includes('/create') &&
              !href.includes('/join') &&
              !href.endsWith('/groups/feed/') &&
              !href.endsWith('/groups/joins/') &&
              !visitedLinks.has(href) // Deduplicar por href
             ) {
            uniqueAndFilteredLinks.push(linkElement);
            visitedLinks.add(href); // Adiciona ao set para evitar duplicatas
          }
        });

        // Resetar visitedLinks para a população final, se necessário, ou usar um novo set
        // Para este escopo, o visitedLinks já contém os hrefs únicos e filtrados.

        uniqueAndFilteredLinks.forEach((linkElement) => {
          const href = linkElement.getAttribute('href');
          let nome = '';
          const nameSelectors = [
            'span[dir="auto"]',
            'span[style*="font-weight: 600"]',
            'span[style*="font-weight: 700"]',
            'span',
            'strong'
          ];
          for (const nameSelector of nameSelectors) {
            const textElement = linkElement.querySelector(nameSelector);
            if (textElement && textElement.innerText.trim()) {
              nome = textElement.innerText.trim();
              break;
            }
          }
          if (! nome) {
            nome = linkElement.innerText.trim();
          }
          nome = nome.split(' · ')[0]; // Remove " · Visitado pela última vez..."
          nome = nome.replace(/\\n/g, ' ').replace(/\\s\\s+/g, ' ').trim();

          // Aplicar os mesmos filtros de nome que em getAccurateGroupCount
          const lowerCaseNome = nome.toLowerCase();
          if (lowerCaseNome === 'criar novo grupo' || 
              lowerCaseNome === 'ver grupo' || 
              lowerCaseNome === 'seu feed' ||
              lowerCaseNome.startsWith('não lida') 
             ) {
            return; // Ignora este link
          }

          if (nome && nome.length > 3) { // Já deduplicado por href acima
            gruposEncontrados.push({
              nome: nome,
              link: href.startsWith('http') ? href : 'https://www.facebook.com' + href
            });
          }
        });
        return gruposEncontrados;
      })();
    `);
    console.log(`Grupos encontrados: ${grupos.length}`);
    sender.send('update-progress', { message: `Busca de grupos concluída. Total: ${grupos.length}`, toolName: 'Buscar Grupos' });
    return grupos;
  } catch (error) {
    console.error('Erro na busca de grupos:', error);
    sender.send('posting-error', 'Erro na busca de grupos:  ' + error.message, 'Buscar Grupos');
    return [];
  }
}

module.exports = {
  automateGroupScraping
};
