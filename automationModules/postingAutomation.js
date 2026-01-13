// automationModules/postingAutomation.js
const { executeJavaScriptInBrowserView, wait } = require('../browserViewAutomation');

/**
 * Automatiza a postagem em grupos ou páginas do Facebook.
 * @param {object} config - Configuração da postagem
 * @param {object} sender - Sender do IPC para atualizações
 * @returns {Promise<Array>} Resultados das postagens
 */
async function automatePosting(config, sender) {
  const { groups, content, settings } = config;
  const results = [];

  console.log('=== INICIANDO POSTAGEM AUTOMATIZADA ===');
  console.log(`Total de destinos: ${groups.length}`);
  console.log(`Modo: ${settings.postMode}`);

  // Se for agendado, não postar agora - apenas salvar para posterior execução
  if (settings.postMode === 'agendado') {
    return await schedulePost(config, sender);
  }

  // Postagem imediata
  for (let i = 0; i < groups.length; i++) {
    const target = groups[i];
    const targetType = target.tipo || 'grupo'; // 'grupo' ou 'pagina'

    sender.send('update-progress', {
      current: i + 1,
      total: groups.length,
      groupName: target.nome,
      toolName: `Postagem em ${targetType === 'grupo' ? 'Grupos' : 'Páginas'}`
    });

    try {
      console.log(`Postando em ${targetType}: ${target.nome}`);

      // Navegar para o grupo/página
      await executeJavaScriptInBrowserView(`window.location.href = '${target.link}'`);
      await wait(3000);

      // Aguardar carregamento da página
      await wait(2000);

      // Encontrar e clicar na área de postagem
      const postResult = await executeJavaScriptInBrowserView(`
        (() => {
          try {
            // Seletores para área de postagem (grupos e páginas)
            const postSelectors = [
              '[data-testid="status-attachment-mentions-input"]',
              '[placeholder*="No que você está pensando"]',
              '[placeholder*="Escreva algo"]',
              '[placeholder*="O que você quer compartilhar"]',
              'div[role="textbox"]',
              'textarea[placeholder*="pensando"]'
            ];

            let postArea = null;
            for (const selector of postSelectors) {
              postArea = document.querySelector(selector);
              if (postArea) break;
            }

            if (!postArea) {
              return { success: false, error: 'Área de postagem não encontrada' };
            }

            // Clicar na área de postagem
            postArea.click();
            return { success: true, message: 'Área de postagem encontrada' };
          } catch (error) {
            return { success: false, error: error.message };
          }
        })();
      `);

      if (!postResult.success) {
        results.push({
          target: target.nome,
          status: 'error',
          message: postResult.error || 'Erro ao encontrar área de postagem'
        });
        continue;
      }

      await wait(1500);

      // Inserir o texto da postagem
      if (content.text) {
        await executeJavaScriptInBrowserView(`
          (() => {
            const postSelectors = [
              '[data-testid="status-attachment-mentions-input"]',
              '[placeholder*="No que você está pensando"]',
              '[placeholder*="Escreva algo"]',
              '[placeholder*="O que você quer compartilhar"]',
              'div[role="textbox"]'
            ];

            let postArea = null;
            for (const selector of postSelectors) {
              postArea = document.querySelector(selector);
              if (postArea) break;
            }

            if (postArea) {
              postArea.focus();
              postArea.innerText = \`${content.text.replace(/`/g, '\\`')}\`;

              // Disparar eventos para o Facebook detectar a mudança
              const inputEvent = new Event('input', { bubbles: true });
              const changeEvent = new Event('change', { bubbles: true });
              postArea.dispatchEvent(inputEvent);
              postArea.dispatchEvent(changeEvent);
            }
          })();
        `);

        await wait(1000);
      }

      // Adicionar imagens se houver
      if (content.images && content.images.length > 0) {
        // Implementar upload de imagens (mais complexo, pode ser adicionado depois)
        console.log('Upload de imagens será implementado em versão futura');
      }

      await wait(1000);

      // Encontrar e clicar no botão de publicar
      const publishResult = await executeJavaScriptInBrowserView(`
        (() => {
          try {
            const publishSelectors = [
              '[data-testid="react-composer-post-button"]',
              'div[aria-label="Publicar"]',
              'div[aria-label="Postar"]',
              'button[type="submit"]',
              'div[role="button"]:not([aria-disabled="true"])'
            ];

            let publishButton = null;
            for (const selector of publishSelectors) {
              const buttons = document.querySelectorAll(selector);
              for (const button of buttons) {
                const text = button.innerText.toLowerCase();
                if (text.includes('publicar') || text.includes('postar') || text.includes('compartilhar')) {
                  publishButton = button;
                  break;
                }
              }
              if (publishButton) break;
            }

            if (!publishButton) {
              return { success: false, error: 'Botão de publicar não encontrado' };
            }

            publishButton.click();
            return { success: true, message: 'Post publicado' };
          } catch (error) {
            return { success: false, error: error.message };
          }
        })();
      `);

      if (publishResult.success) {
        results.push({
          target: target.nome,
          status: 'success',
          message: 'Post publicado com sucesso'
        });
        console.log(`✅ Post publicado em: ${target.nome}`);
      } else {
        results.push({
          target: target.nome,
          status: 'error',
          message: publishResult.error || 'Erro ao publicar'
        });
        console.log(`❌ Erro ao publicar em: ${target.nome}`);
      }

      // Aguardar antes da próxima postagem
      if (i < groups.length - 1) {
        console.log(`Aguardando ${settings.delayBetweenPosts / 1000} segundos antes da próxima postagem...`);
        await wait(settings.delayBetweenPosts);
      }

    } catch (error) {
      console.error(`Erro ao postar em ${target.nome}:`, error);
      results.push({
        target: target.nome,
        status: 'error',
        message: error.message
      });
    }
  }

  return results;
}

/**
 * Agenda um post para ser executado posteriormente
 * @param {object} config - Configuração da postagem
 * @param {object} sender - Sender do IPC
 * @returns {Promise<Array>} Resultado do agendamento
 */
async function schedulePost(config, sender) {
  const { groups, content, settings } = config;

  try {
    // Criar objeto de agendamento
    const scheduledPost = {
      id: Date.now().toString(),
      targets: groups,
      content: content,
      scheduleDate: settings.scheduleDate,
      scheduleTime: settings.scheduleTime,
      createdAt: new Date().toISOString(),
      status: 'agendado'
    };

    // Aqui você pode salvar em um arquivo JSON ou banco de dados
    // Por simplicidade, vamos apenas simular o agendamento
    console.log('Post agendado:', scheduledPost);

    sender.send('update-progress', {
      message: `Post agendado para ${settings.scheduleDate} às ${settings.scheduleTime}`,
      toolName: 'Agendamento'
    });

    return [{
      status: 'success',
      message: `Post agendado para ${groups.length} destinos em ${settings.scheduleDate} às ${settings.scheduleTime}`
    }];

  } catch (error) {
    console.error('Erro ao agendar post:', error);
    return [{
      status: 'error',
      message: 'Erro ao agendar post: ' + error.message
    }];
  }
}

module.exports = {
  automatePosting,
  schedulePost
};
