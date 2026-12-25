module.exports = {
  import: ['../cspell.config.cjs'],
  // The English dictionary can't check Arabic script.
  ignoreRegExpList: ['/\\p{Script=Arabic}+/gu'],
};
