/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Noto Sans TC"',
          '"PingFang TC"',
          '"Microsoft JhengHei"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      colors: {
        // 霧藍銀河介面色階（同時相容既有 surface-* 寫法）
        surface: {
          950: '#0E1625', // 背景
          900: '#131F32', // 側邊欄 / 深層面板
          850: '#1A2940', // 卡片
          800: '#22334D', // 懸停與強調層
        },
        galaxy: {
          bg: '#0E1625',
          sidebar: '#131F32',
          card: '#1A2940',
          border: '#2B3D57',
          primary: '#8294F5',
          accent: '#55B9CC',
          text: '#EDF3FC',
          muted: '#9AABC2',
        },
        status: {
          ongoing: '#55BBA7',
          upcoming: '#8294F5',
          ending: '#E47B88',
          tba: '#E4B65F',
          ended: '#8492A6',
        },
      },
    },
  },
  plugins: [],
};