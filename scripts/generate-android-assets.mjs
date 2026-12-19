import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const ICON_SVG = path.join(ROOT, 'resources', 'icon.svg');
const ICON_FG_SVG = path.join(ROOT, 'resources', 'icon-foreground.svg');
const SPLASH_SVG = path.join(ROOT, 'resources', 'splash.svg');
const PUBLIC_DIR = path.join(ROOT, 'public');
const ANDROID_RES_DIR = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');

const MIPMAP_SIZES = [
  { density: 'mdpi', launcher: 48, foreground: 108 },
  { density: 'hdpi', launcher: 72, foreground: 162 },
  { density: 'xhdpi', launcher: 96, foreground: 216 },
  { density: 'xxhdpi', launcher: 144, foreground: 324 },
  { density: 'xxxhdpi', launcher: 192, foreground: 432 },
];

const SPLASH_SIZES = [
  { dir: 'drawable', width: 1080, height: 1920 },
  { dir: 'drawable-port-mdpi', width: 320, height: 480 },
  { dir: 'drawable-port-hdpi', width: 480, height: 800 },
  { dir: 'drawable-port-xhdpi', width: 720, height: 1280 },
  { dir: 'drawable-port-xxhdpi', width: 960, height: 1600 },
  { dir: 'drawable-port-xxxhdpi', width: 1280, height: 1920 },
  { dir: 'drawable-land-hdpi', width: 800, height: 480 },
  { dir: 'drawable-land-xhdpi', width: 1280, height: 720 },
];

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function renderCircleIcon(svgBuffer, size, outPath) {
  const circleMask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );
  await sharp(svgBuffer, { density: 300 })
    .resize(size, size)
    .composite([{ input: circleMask, blend: 'dest-in' }])
    .png()
    .toFile(outPath);
}

async function main() {
  const [iconBuf, fgBuf, splashBuf] = await Promise.all([
    fs.readFile(ICON_SVG),
    fs.readFile(ICON_FG_SVG),
    fs.readFile(SPLASH_SVG),
  ]);

  // 1. Generate PWA PNG icons in public/
  await fs.mkdir(PUBLIC_DIR, { recursive: true });
  await Promise.all([
    sharp(iconBuf, { density: 300 }).resize(192, 192).png().toFile(path.join(PUBLIC_DIR, 'icon-192.png')),
    sharp(iconBuf, { density: 300 }).resize(512, 512).png().toFile(path.join(PUBLIC_DIR, 'icon-512.png')),
    sharp(iconBuf, { density: 300 }).resize(180, 180).png().toFile(path.join(PUBLIC_DIR, 'apple-touch-icon.png')),
  ]);
  console.log('Generated PWA PNG icons in public/');

  // 2. If Android Capacitor project exists, generate native mipmaps, adaptive icons, splash & theme XMLs
  if (!(await exists(ANDROID_RES_DIR))) {
    console.log('No android/app/src/main/res directory yet — skipping Android native res generation.');
    return;
  }

  for (const { density, launcher, foreground } of MIPMAP_SIZES) {
    const dir = path.join(ANDROID_RES_DIR, `mipmap-${density}`);
    await fs.mkdir(dir, { recursive: true });
    await Promise.all([
      sharp(iconBuf, { density: 300 }).resize(launcher, launcher).png().toFile(path.join(dir, 'ic_launcher.png')),
      renderCircleIcon(iconBuf, launcher, path.join(dir, 'ic_launcher_round.png')),
      sharp(fgBuf, { density: 300 })
        .resize(foreground, foreground)
        .png()
        .toFile(path.join(dir, 'ic_launcher_foreground.png')),
    ]);
  }

  // Adaptive icon XMLs (Android 8+)
  const anydpiDir = path.join(ANDROID_RES_DIR, 'mipmap-anydpi-v26');
  await fs.mkdir(anydpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  await Promise.all([
    fs.writeFile(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8'),
    fs.writeFile(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8'),
  ]);

  // Splash Screen drawables
  for (const { dir: subDir, width, height } of SPLASH_SIZES) {
    const targetDir = path.join(ANDROID_RES_DIR, subDir);
    await fs.mkdir(targetDir, { recursive: true });
    await sharp(splashBuf, { density: 200 })
      .resize(width, height, { fit: 'cover', position: 'center', background: '#0F3D2E' })
      .png()
      .toFile(path.join(targetDir, 'splash.png'));
  }

  // Values: colors.xml & styles.xml
  const valuesDir = path.join(ANDROID_RES_DIR, 'values');
  await fs.mkdir(valuesDir, { recursive: true });

  const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#0F3D2E</color>
    <color name="colorPrimaryDark">#0F3D2E</color>
    <color name="colorAccent">#D8B36A</color>
    <color name="splash_background">#0F3D2E</color>
</resources>
`;

  const launcherBgXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0F3D2E</color>
</resources>
`;

  const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
        <item name="android:statusBarColor">@color/colorPrimaryDark</item>
        <item name="android:navigationBarColor">@color/colorPrimaryDark</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:statusBarColor">@color/colorPrimaryDark</item>
        <item name="android:navigationBarColor">@color/colorPrimaryDark</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/splash</item>
        <item name="android:statusBarColor">@color/splash_background</item>
        <item name="android:navigationBarColor">@color/splash_background</item>
    </style>
</resources>
`;

  await Promise.all([
    fs.writeFile(path.join(valuesDir, 'colors.xml'), colorsXml, 'utf8'),
    fs.writeFile(path.join(valuesDir, 'ic_launcher_background.xml'), launcherBgXml, 'utf8'),
    fs.writeFile(path.join(valuesDir, 'styles.xml'), stylesXml, 'utf8'),
  ]);

  console.log('Generated Android native mipmaps, adaptive icons, splash drawables, colors.xml & styles.xml!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
