const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
module.exports = function buildHash() {
  const root = path.resolve(__dirname, '..');
  const hash = crypto.createHash('sha256');
  for (const file of ['contracts/Exchange.sol','contracts/Factory.sol','contracts/LPToken.sol','contracts/MockToken.sol','hardhat.config.js','package-lock.json']) {
    hash.update(file); hash.update(fs.readFileSync(path.join(root,file)));
  }
  return hash.digest('hex');
};
