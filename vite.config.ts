import { defineConfig, transformWithEsbuild } from "vite";

/** Um sombreador em texto, sem comentário, recuo nem espaço à toa. Linha de `#` fica como está: ali o espaço tem sentido. */
const sombreadorEnxuto = (texto: string): string =>
  !texto.includes("\\n") ? texto : `"${texto.slice(1, -1).split(/(?:\\n)+(?:\\t)*/).map((l) => (/^\s*#/.test(l) ? l : l.replace(/\s*\/\/.*$/, "").replace(/\s*([=,(){};*])\s*/g, "$1"))).join("\\n")}"`;

export default defineConfig({
  publicDir: false,
  css: { postcss: { plugins: [] } },
  oxc: { jsx: { runtime: "classic" } },
  build: {
    outDir: ".",
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: "src/index.tsx", formats: ["es"], fileName: () => "plugin.js" },
    rolldownOptions: { output: { codeSplitting: false } },
    minify: false,
  },
  plugins: [
    {
      name: "plugin-contract",
      enforce: "pre",
      apply: "build",
      resolveId(id) {
        if (/^react(?:-dom)?(?:\/|$)/.test(id) || id === "@buzz/author")
          throw new Error("Buzz supplies React and the plugin API at runtime; import them as types only");
      },
      generateBundle(_options, bundle) {
        const outputs = Object.values(bundle);
        const module = outputs[0] as any;
        if (outputs.length !== 1 || module?.type !== "chunk" || module.imports.length)
          throw new Error("A Buzz plugin is one self-contained plugin.js module");
        if (!module.exports.includes("apply")) throw new Error("plugin.js must export apply(ctx)");
      },
    },
    {
      // O CSS dos painéis mora em textos `ALGO_CSS`, e o esbuild não mexe em texto; recuo e comentário saem aqui.
      name: "plugin-texto-enxuto",
      apply: "build",
      transform(code, id) {
        // Os shaders do three vêm em texto com tabulação no começo de cada linha.
        if (id.includes("/three/build/three.")) return { code: code.replace(/"(?:[^"\\\n]|\\.){40,}"/g, sombreadorEnxuto), map: null };
        if (!id.includes("/src/") || !/_CSS = `/.test(code)) return null;
        return { code: code.replace(/_CSS = `[^`]*`/g, (css) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s+/g, "\n")), map: null };
      },
    },
    {
      // Em lib ES o vite não tira espaços nem renomeia tudo; o esbuild compacta o plugin.js inteiro.
      name: "plugin-minify",
      apply: "build",
      async generateBundle(_options, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") continue;
          const out = await transformWithEsbuild(chunk.code, chunk.fileName, {
            minify: true,
            format: "esm",
            charset: "utf8",
            legalComments: "inline",
          });
          chunk.code = out.code;
        }
      },
    },
  ],
});
