/* macOS: у программы нет платной подписи Apple, поэтому подписываем её «для себя» (ad-hoc).
   Без этого Mac на процессорах Apple (M1 и новее) считает программу повреждённой и не запускает. */
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
