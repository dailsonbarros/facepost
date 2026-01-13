function delay(min = 800, max = 2000) {
  return new Promise(r => setTimeout(r, Math.random() * (max - min) + min));
}

async function click(webContents, x, y) {
  await delay();
  webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left' });
  await delay(50, 150);
  webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left' });
}

async function typeText(webContents, text) {
  for (const char of text) {
    webContents.sendInputEvent({ type: 'char', keyCode: char });
    await delay(80, 220);
  }
}

async function scroll(webContents, amount = 300) {
  webContents.sendInputEvent({
    type: 'mouseWheel',
    deltaY: amount,
    x: 400,
    y: 400
  });
  await delay(600, 1600);
}

module.exports = { delay, click, typeText, scroll };
