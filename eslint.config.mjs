import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.nao-data/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
