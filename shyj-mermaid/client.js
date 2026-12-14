window.__ModuleLoader__.load({
  id: '@shyj/mermaid',
  factory(require) {
    'use strict';

    const React = require('react');
    const { useState, useEffect, useRef, useCallback } = React;
    const h = React.createElement;

    const MERMAID_CDN = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.3/dist/mermaid.esm.min.mjs';
    const P = 'dsh-mr';

    /* ------------------------------------------------------------------ *
     *  Mermaid singleton loader
     * ------------------------------------------------------------------ */
    let mermaidPromise = null;
    function loadMermaid() {
      if (mermaidPromise) return mermaidPromise;
      mermaidPromise = (async () => {
        const mod = await import(/* @vite-ignore */ MERMAID_CDN);
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'loose',
          theme: 'base',
          fontSize: 14,
          themeVariables: {
            fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
            fontSize: '14px',
            primaryColor: '#e8f5f0',
            primaryTextColor: '#1a3c2e',
            primaryBorderColor: '#10a37f',
            lineColor: '#6b7280',
            secondaryColor: '#f0f4f8',
            tertiaryColor: '#f7f7f8',
            mainBkg: '#e8f5f0',
            nodeBorder: '#10a37f',
            clusterBkg: '#f7f7f8',
            clusterBorder: '#d1d5db',
            defaultLinkColor: '#6b7280',
            edgeLabelBackground: '#ffffff',
          },
          flowchart: { curve: 'basis', padding: 16, nodeSpacing: 40, rankSpacing: 40 },
          sequence: { actorMargin: 60, boxMargin: 8, noteMargin: 8, messageMargin: 35 },
        });
        return mermaid;
      })();
      return mermaidPromise;
    }


    /**
     * mermaid sizes a <foreignObject> as `lines x fontSize`, but the browser lays
     * the text out with the host page's own line box. When that box is taller the
     * last line spills past the foreignObject edge and is cut off mid-glyph.
     * Measure each label after mount and grow its box to the real text height,
     * shifting it up by half the growth so it stays centred on its anchor.
     * @param root - the mounted diagram container.
     */
    function fitLabels(root) {
      if (!root) return;
      for (const fo of root.querySelectorAll('foreignObject')) {
        const inner = fo.firstElementChild;
        if (!inner) continue;
        // The mirrored element is clipped by the foreignObject, so its measured
        // height equals the box height whether or not text spills. Count the
        // lines and multiply by the line box the browser actually uses instead.
        const style = getComputedStyle(inner);
        const line = parseFloat(style.lineHeight)
          || parseFloat(style.fontSize) * 1.2;
        const lines = inner.querySelectorAll('br').length + 1;
        const want = Math.ceil(lines * line);
        const have = Number(fo.getAttribute('height')) || 0;
        if (!want || want <= have + 0.5) continue;
        fo.setAttribute('height', String(want));
        const g = fo.parentElement;
        const m = (g && g.getAttribute('transform') || '')
          .match(/translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/);
        if (m) {
          g.setAttribute('transform', `translate(${m[1]}, ${Number(m[2]) - (want - have) / 2})`);
        }
      }
    }

    /**
     * mermaid.render() shares parser/measuring state across calls, so
     * concurrent invocations corrupt each other and yield empty SVGs.
     * Serialize every render through this chain.
     */
    let renderChain = Promise.resolve();
    let renderSeq = 0;
    function renderDiagram(code) {
      const run = renderChain.then(async () => {
        const mermaid = await loadMermaid();
        const id = `${P}-svg-${++renderSeq}`;
        try {
          const out = await mermaid.render(id, code);
          return out.svg || '';
        } finally {
          // mermaid leaves a measuring node behind on some code paths
          document.getElementById(id)?.remove();
          document.getElementById('d' + id)?.remove();
        }
      });
      // Keep the chain alive even when one render rejects.
      renderChain = run.catch(() => {});
      return run;
    }

    /* ------------------------------------------------------------------ *
     *  Styles
     * ------------------------------------------------------------------ */
    const STYLE_TEXT = `
.${P}-card{border:1px solid var(--dsw-alias-border-subtle,#e5e7eb);border-radius:10px;background:var(--dsw-alias-surface-raised,#fff);margin:12px 0;overflow:hidden}
.${P}-toolbar{display:flex;align-items:center;gap:4px;padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-subtle,#e5e7eb);background:var(--dsw-alias-surface-sunken,#f9fafb)}
.${P}-btn{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:26px;padding:0 8px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-text-secondary,#6b7280);cursor:pointer;font-size:12px;font-family:inherit;line-height:1;white-space:nowrap;flex:none;transition:background .12s,color .12s}
.${P}-btn:hover{background:var(--dsw-alias-surface-hover,#f3f4f6);color:var(--dsw-alias-text-primary,#1f2937)}
.${P}-btn:active{transform:scale(.94)}
.${P}-btn[data-active="true"]{color:var(--dsw-alias-text-primary,#1f2937);background:var(--dsw-alias-surface-hover,#f3f4f6)}
.${P}-spacer{flex:1}
.${P}-label{color:var(--dsw-alias-text-tertiary,#9ca3af);font-size:11px;user-select:none}
.${P}-body{padding:16px;display:flex;align-items:center;justify-content:center;min-height:60px;overflow:auto;max-height:520px}
.${P}-zoomable{cursor:zoom-in}
/* Never clip diagram text. mermaid sizes foreignObject boxes from its own font
   metrics while the browser lays the text out with the host page's line box, so a
   multi-line label can overflow its box and lose its last line. Letting the SVG and
   every foreignObject overflow keeps the text whole at the cost of a little layout
   spill, which beats silently dropping a line. */
.${P}-body foreignObject{ overflow:visible }
.${P}-body foreignObject > div{ overflow:visible !important }
.${P}-body .label, .${P}-body .edgeLabel, .${P}-body .nodeLabel{ overflow:visible !important }
.${P}-body>div{max-width:100%}
.${P}-body svg{max-width:100%;display:block;overflow:visible}
.${P}-source{margin:0;padding:12px 14px;font-family:ui-monospace,"SF Mono",monospace;font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-text-primary,#1f2937);background:var(--dsw-alias-surface-sunken,#f9fafb);max-height:400px;overflow:auto}
.${P}-err{padding:12px 14px;color:#dc2626;font-size:12.5px;font-family:ui-monospace,monospace;white-space:pre-wrap}
.${P}-muted{color:var(--dsw-alias-text-tertiary,#9ca3af);font-size:13px}
`;

    function useStyles() {
      useEffect(() => {
        const style = document.createElement('style');
        style.id = `${P}-styles`;
        style.textContent = STYLE_TEXT;
        document.head.appendChild(style);
        return () => style.remove();
      }, []);
    }

    /* ------------------------------------------------------------------ *
     *  Full-screen viewer
     * ------------------------------------------------------------------ */
    function Viewer({ svg, onClose }) {
      const [scale, setScale] = useState(1);
      const [pos, setPos] = useState({ x: 0, y: 0 });
      const drag = useRef(null);

      useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
      }, [onClose]);

      const onWheel = (e) => {
        e.preventDefault();
        setScale((s) => Math.max(0.1, Math.min(20, s * (e.deltaY > 0 ? 0.9 : 1.1))));
      };
      const onMouseDown = (e) => {
        drag.current = { sx: e.clientX, sy: e.clientY, tx: pos.x, ty: pos.y };
      };
      const onMouseMove = (e) => {
        if (!drag.current) return;
        setPos({
          x: drag.current.tx + (e.clientX - drag.current.sx),
          y: drag.current.ty + (e.clientY - drag.current.sy),
        });
      };
      const onMouseUp = () => { drag.current = null; };

      const openTab = () => {
        if (!svg) return;
        const w = window.open('', '_blank');
        if (!w) return;
        w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Mermaid</title>` +
          `<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}</style></head>` +
          `<body>${svg}</body></html>`);
        w.document.close();
      };

      const btn = (title, text, onClick) =>
        h('button', { className: `${P}-btn`, title, onClick }, text);

      return h('div', {
        className: `${P}-overlay`,
        style: { position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,.72)', display: 'flex', flexDirection: 'column' },
      },
        h('div', {
          className: `${P}-overlay-bar`,
          style: { display: 'flex', alignItems: 'center', gap: 4, padding: '8px 12px', background: 'rgba(20,20,20,.9)', color: '#ddd' },
        },
          btn('关闭 (Esc)', '✕', onClose),
          h('span', { className: `${P}-spacer` }),
          h('span', { className: `${P}-label`, style: { color: '#999' } }, 'mermaid 大图查看'),
          h('span', { className: `${P}-spacer` }),
          btn('缩小', '－', () => setScale((s) => Math.max(0.1, s / 1.2))),
          btn('放大', '＋', () => setScale((s) => Math.min(20, s * 1.2))),
          btn('适应宽度', '⤢', () => { setScale(1); setPos({ x: 0, y: 0 }); }),
          btn('新标签页打开', '↗', openTab),
        ),
        h('div', {
          className: `${P}-overlay-stage`,
          style: { flex: 1, overflow: 'hidden', position: 'relative', cursor: 'grab', display: 'flex', alignItems: 'center', justifyContent: 'center' },
          onWheel,
          onMouseDown,
          onMouseMove,
          onMouseUp,
          onMouseLeave: onMouseUp,
        },
          h('div', {
            style: {
              position: 'absolute', inset: 24, background: '#fff', borderRadius: 8,
              overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
            },
          },
            svg
              ? h('div', {
                  style: { transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})` },
                  dangerouslySetInnerHTML: { __html: svg },
                })
              : h('div', { className: `${P}-muted` }, '无已渲染图表'),
          ),
        ),
      );
    }

    /* ------------------------------------------------------------------ *
     *  Mermaid fence layer
     * ------------------------------------------------------------------ */
    function MermaidFence({ code, streaming, children }) {
      useStyles();

      const [svg, setSvg] = useState('');
      const [error, setError] = useState('');
      const [mode, setMode] = useState('chart');
      const [zoom, setZoom] = useState(1);
      const [viewerOpen, setViewerOpen] = useState(false);
      const [copied, setCopied] = useState(false);
      const stage = useRef(null);

      // While the fence is still streaming its source is partial; render the
      // plain code block so a half-written diagram never shows as an error.
      useEffect(() => {
        if (streaming) return;
        let cancelled = false;
        renderDiagram(code).then((svgOut) => {
          if (cancelled) return;
          setSvg(svgOut);
          setError('');
        }).catch((err) => {
          if (cancelled) return;
          setError(err && err.message ? err.message : String(err));
          setSvg('');
        });
        return () => { cancelled = true; };
      }, [code, streaming]);

      // mermaid's label boxes are sized from its own metrics, not the host page's
      // line box, so grow any box that the rendered text overflows.
      useEffect(() => {
        if (svg) fitLabels(stage.current);
      }, [svg]);

      const copy = useCallback(() => {
        navigator.clipboard.writeText(code).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }).catch(() => {});
      }, [code]);

      if (streaming) return children;

      const btn = (title, text, onClick, active) =>
        h('button', {
          className: `${P}-btn`, title, onClick,
          'data-active': active ? 'true' : undefined,
        }, text);

      const toolbar = h('div', { className: `${P}-toolbar` },
        btn('图表', '图表', () => setMode('chart'), mode === 'chart'),
        btn('源码', '源码', () => setMode('source'), mode === 'source'),
        h('span', { className: `${P}-spacer` }),
        h('span', { className: `${P}-label` }, 'mermaid'),
        h('span', { className: `${P}-spacer` }),
        mode === 'chart' && btn('缩小', '－', () => setZoom((z) => Math.max(0.2, z / 1.2))),
        mode === 'chart' && btn('放大', '＋', () => setZoom((z) => Math.min(5, z * 1.2))),
        mode === 'chart' && svg && btn('大图查看', '大图', () => setViewerOpen(true)),
        btn('复制源码', copied ? '已复制' : '复制', copy),
      );

      let content;
      if (mode === 'source') {
        content = h('pre', { className: `${P}-source` }, code);
      } else if (error) {
        content = h('div', { className: `${P}-err` }, `渲染失败: ${error}`);
      } else if (!svg) {
        content = h('div', { className: `${P}-body` },
          h('span', { className: `${P}-muted` }, '加载 mermaid…'));
      } else {
        content = h('div', {
          className: `${P}-body ${P}-zoomable`,
          ref: stage,
          title: '点击查看大图',
          onClick: () => setViewerOpen(true),
        },
          h('div', {
            style: { transform: `scale(${zoom})`, transformOrigin: 'center center' },
            dangerouslySetInnerHTML: { __html: svg },
          }));
      }

      return h(React.Fragment, null,
        h('div', { className: `${P}-card` }, toolbar, content),
        viewerOpen ? h(Viewer, { svg, onClose: () => setViewerOpen(false) }) : null,
      );
    }

    /* ------------------------------------------------------------------ *
     *  Plugin
     * ------------------------------------------------------------------ */
    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
          name: 'conversation.chat.markdown.fence',
          key: 'mermaid',
          id: 'shyj-mermaid/fence/mermaid',
        }, MermaidFence));
      },
    };
  },
});
