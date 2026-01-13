// automationModules/groupPoster.js
const {
  navigateBrowserViewTo,
  waitForSelectorInBrowserView,
  typeTextInBrowserView,
  clickElementInBrowserView,
  wait,
  checkLoginStatusInBrowserView
} = require('../browserViewAutomation');

/**
 * Automação para postar em grupos do Facebook.
 * @param {object} config - Configurações da postagem (grupos, conteúdo, etc.).
 * @param {object} sender - O objeto sender do IPC para enviar atualizações de progresso.
 * @returns {Promise<Array<object>>} - Resultados da postagem para cada grupo.
 */
async function automatePostToGroups(config, sender) {
  const { groups, content, settings } = config;
  const results = [];

  console.log('=== INICIANDO AUTOMAÇÃO DE POSTAGEM EM GRUPOS ===');

  try {
    const isLoggedIn = await checkLoginStatusInBrowserView();
    if (!isLoggedIn) {
      console.error('Usuário não está logado no Facebook no BrowserView. Abortando postagem.');
      sender.send('posting-error', 'Por favor, faça login no Facebook no BrowserView antes de postar.', 'Postagem em Grupos');
      return results;
    }
  } catch (error) {
    console.error('Erro ao verificar login:', error. message);
    sender.send('posting-error', 'Erro ao verificar login: ' + error.message, 'Postagem em Grupos');
    return results;
  }

  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    sender.send('update-progress', {
      current: i + 1,
      total: groups.length,
      groupName: group.nome,
      toolName: 'Postagem em Grupos'
    });

    console.log(`[Postagem] Processando grupo ${i + 1}/${groups.length}: ${group. nome}`);

    try {
      await navigateBrowserViewTo(group. link);

      const postTriggerSelectors = [
        '[data-testid="status-attachment-mentions-input"]',
        'div[aria-label*="Escreva algo"]',
        'div[role="textbox"]',
        'textarea[placeholder*="Escreva algo"]'
      ];

      let postTriggerFound = false;
      for (const selector of postTriggerSelectors) {
        try {
          console.log(`[Postagem] Tentando clicar no trigger de postagem: ${selector}`);
          await waitForSelectorInBrowserView(selector, 10000);
          await clickElementInBrowserView(selector);
          postTriggerFound = true;
          break;
        } catch (e) {
          console.log(`[Postagem] Trigger ${selector} não encontrado, tentando próximo...`);
        }
      }

      if (!postTriggerFound) {
        throw new Error('Não foi possível encontrar o campo para iniciar a postagem.');
      }

      await wait(2000);

      const postInputSelectors = [
        'div[aria-label*="Escreva algo"]',
        'div[role="textbox"]',
        'div. notranslate._5rpu',
        '[contenteditable="true"]'
      ];

      let postInputFound = false;
      for (const selector of postInputSelectors) {
        try {
          console.log(`[Postagem] Tentando digitar no campo:  ${selector}`);
          await waitForSelectorInBrowserView(selector, 5000);
          await typeTextInBrowserView(selector, content. text);
          postInputFound = true;
          break;
        } catch (e) {
          console.log(`[Postagem] Campo ${selector} não encontrado, tentando próximo...`);
        }
      }

      if (! postInputFound) {
        throw new Error('Não foi possível encontrar o campo de texto para a postagem.');
      }

      const publishButtonSelectors = [
        'div[aria-label="Publicar"][role="button"]',
        'div[aria-label="Publicar"]',
        'button[type="submit"]',
        'div[aria-label="Post"][role="button"]'
      ];

      let publishButtonFound = false;
      for (const selector of publishButtonSelectors) {
        try {
          console.log(`[Postagem] Tentando clicar no botão publicar: ${selector}`);
          await waitForSelectorInBrowserView(selector, 5000);
          await clickElementInBrowserView(selector);
          publishButtonFound = true;
          break;
        } catch (e) {
          console.log(`[Postagem] Botão Publicar ${selector} não encontrado, tentando próximo...`);
        }
      }

      if (!publishButtonFound) {
        throw new Error('Não foi possível encontrar o botão "Publicar".');
      }

      console.log(`[Postagem] Postagem bem-sucedida no grupo:  ${group.nome}`);
      results.push({ group:  group.nome, status: 'success' });
      sender.send('update-progress', { message: `✅ Postado em:  ${group.nome}`, toolName: 'Postagem em Grupos' });

    } catch (error) {
      console.error(`[Postagem] Erro ao postar no grupo ${group.nome}:`, error.message);
      results.push({ group: group.nome, status: 'error', error: error. message });
      sender.send('posting-error', `Erro ao postar em ${group.nome}:  ${error.message}`, 'Postagem em Grupos');
    }

    await wait(settings.delayBetweenPosts || 5000);
  }

  console.log('=== FIM DA AUTOMAÇÃO DE POSTAGEM EM GRUPOS ===');
  return results;
}

module.exports = {
  automatePostToGroups
};