/* Tailwind v3 빌드 설정 — cdn.tailwindcss.com(브라우저 실시간 컴파일)을 대체하는 정적 CSS(dist/tw.css)용
   새 클래스를 HTML 에 추가했다면 다시 빌드:  npx tailwindcss@3.4.17 -c tailwind.config.cjs -o dist/tw.css --minify */
const COLORS = 'slate|gray|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
module.exports = {
  content: ['./*.html', './*.js', '!./node_modules/**'],
  safelist: [
    // JS 에서 문자열로 조합되는 색상 클래스 (bg-${color}-500 등)
    { pattern: new RegExp(`^(bg|text|border|ring|from|to)-(${COLORS})-(300|400|500|600|700)$`) },
    { pattern: new RegExp(`^bg-(${COLORS})-500\\/(10|20|30)$`) },
  ],
  theme: { extend: {} },
};
