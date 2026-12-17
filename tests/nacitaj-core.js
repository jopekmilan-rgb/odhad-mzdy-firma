// Vytiahne CORE z index.html (medzi značkami CORE-START a CORE-END), rovnako ako appka.
const fs = require('fs'), path = require('path');
module.exports = function nacitajCore(html) {
  const t = fs.readFileSync(html || path.join(__dirname, '..', 'index.html'), 'utf8');
  const kod = t.split('/*CORE-START*/')[1].split('/*CORE-END*/')[0];
  return new Function(kod + ';return CORE;')();
};
