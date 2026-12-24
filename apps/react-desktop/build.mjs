// Bundles the React Native app and the renderer into one module for QuickJS.
//   node build.mjs <output directory>
import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shim = (name) => join(here, "shims", name);
const replacements = {
  "react-native": shim("react-native.ts"),
  "lucide-react-native": shim("icons.tsx"),
  "react-native-svg": shim("svg.ts"),
  "expo-clipboard": shim("expo-clipboard.ts"),
};
const expo = /^(expo-font|expo-status-bar|react-native-safe-area-context|@expo-google-fonts\/.*)$/;

await build({
  entryPoints: [join(here, "renderer/main.tsx")],
  outfile: join(process.argv[2], "app.mjs"),
  bundle: true,
  // QuickJS is neither Node nor a browser: take each package's plain entry point.
  platform: "neutral",
  mainFields: ["module", "main"],
  format: "esm",
  target: "es2023",
  external: ["qjs:std", "qjs:os"],
  define: { "process.env.NODE_ENV": '"production"' },
  jsx: "automatic",
  tsconfig: join(here, "tsconfig.json"),
  logLevel: "warning",
  plugins: [{
    name: "desktop",
    setup(bundler) {
      // Bare imports: a shim, or this folder's packages, also for the sources in ../react-native.
      bundler.onResolve({ filter: /^[^./]/ }, async (args) => {
        if (args.path === "#app") return { path: join(here, "../react-native/App.tsx") };
        if (replacements[args.path]) return { path: replacements[args.path] };
        if (expo.test(args.path)) return { path: shim("expo.ts") };
        if (args.path.startsWith("qjs:") || args.resolveDir.startsWith(here)) return undefined;
        return bundler.resolve(args.path, { kind: args.kind, resolveDir: here });
      });
    },
  }],
});
