import './site.css';
import { brandName } from '../lib/presentation.mjs';
export const metadata = {
  title: { default: brandName, template: '%s · ' + brandName },
  description: '设计专业课程答疑、作业拆解与课程 Skill。'
};

export default function RootLayout({ children }) {
  return <html lang="zh-Hans"><body>{children}</body></html>;
}
