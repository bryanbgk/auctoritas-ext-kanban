// sdk/auctoritas.ts
/** Ajuda de tipagem para declarar uma extensão. */
function defineExtension(ext) {
	return ext;
}
// sdk/react.ts
var shared$1 = globalThis.__AUCTORITAS__;
if (!shared$1) throw new Error("Auctoritas: React compartilhado não encontrado. A extensão precisa rodar dentro do app.");
var { Children, Component, Fragment: Fragment$1, PureComponent, StrictMode, Suspense, cloneElement, createContext, createElement, createRef, forwardRef, isValidElement, lazy, memo, startTransition, use, useActionState, useCallback, useContext, useDebugValue, useDeferredValue, useEffect, useId, useImperativeHandle, useInsertionEffect, useLayoutEffect, useMemo, useOptimistic, useReducer, useRef, useState, useSyncExternalStore, useTransition, version: version$1 } = shared$1.React;
// src/recurrence.ts
var UNIT_LABELS = {
	day: {
		one: "dia",
		many: "dias",
		every: "Todo dia"
	},
	week: {
		one: "semana",
		many: "semanas",
		every: "Toda semana"
	},
	month: {
		one: "mês",
		many: "meses",
		every: "Todo mês"
	},
	year: {
		one: "ano",
		many: "anos",
		every: "Todo ano"
	}
};
function describeRecurrence(r) {
	const l = UNIT_LABELS[r.unit];
	return r.every === 1 ? l.every : `A cada ${r.every} ${l.many}`;
}
function normalizeRecurrence(raw) {
	if (!raw || typeof raw !== "object") return void 0;
	const r = raw;
	const unit = r.unit && r.unit in UNIT_LABELS ? r.unit : "day";
	const out = {
		every: Math.min(999, Math.max(1, Math.round(Number(r.every) || 1))),
		unit,
		skipPast: r.skipPast !== false
	};
	if (r.anchorDay && r.anchorDay >= 1 && r.anchorDay <= 31) out.anchorDay = r.anchorDay;
	if (typeof r.spawnedTaskId === "string") out.spawnedTaskId = r.spawnedTaskId;
	return out;
}
function parse(date) {
	const [y, m, d] = date.split("-").map(Number);
	return [
		y,
		m,
		d
	];
}
function fmt(y, m, d) {
	return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function daysInMonth(y, m) {
	return new Date(y, m, 0).getDate();
}
/** Soma o intervalo a uma data 'YYYY-MM-DD'. */
function addInterval(date, every, unit, anchorDay) {
	const [y, m, d] = parse(date);
	if (unit === "day" || unit === "week") {
		const days = unit === "day" ? every : every * 7;
		const next = new Date(y, m - 1, d + days);
		return fmt(next.getFullYear(), next.getMonth() + 1, next.getDate());
	}
	const months = unit === "month" ? every : every * 12;
	const total = y * 12 + (m - 1) + months;
	const ny = Math.floor(total / 12);
	const nm = total % 12 + 1;
	return fmt(ny, nm, Math.min(anchorDay ?? d, daysInMonth(ny, nm)));
}
/**
* Próxima data limite a partir da data limite anterior (`base`).
* Com `skipPast`, pula ocorrências que já ficaram no passado em relação a `today`.
*/
function nextDueDate(base, r, today) {
	const anchor = r.anchorDay ?? parse(base)[2];
	let next = addInterval(base, r.every, r.unit, anchor);
	if (r.skipPast) for (let i = 0; i < 5e3 && next < today; i++) next = addInterval(next, r.every, r.unit, anchor);
	return next;
}
// src/board.ts
var EXT_ID = "kanban";
var DEFAULT_BOARD = {
	columns: [
		{
			id: "a-fazer",
			name: "A fazer"
		},
		{
			id: "fazendo",
			name: "Fazendo"
		},
		{
			id: "concluido",
			name: "Concluído"
		}
	],
	initialColumnId: "a-fazer",
	doneColumnId: "concluido",
	triggerColumnId: null
};
function normalizeBoard(raw) {
	const b = raw && typeof raw === "object" ? raw : {};
	const seen = /* @__PURE__ */ new Set();
	const columns = [];
	for (const c of Array.isArray(b.columns) ? b.columns : []) {
		if (!c || typeof c.id !== "string" || seen.has(c.id)) continue;
		const name = String(c.name ?? "").trim().slice(0, 40) || "Sem nome";
		seen.add(c.id);
		columns.push({
			id: c.id,
			name
		});
		if (columns.length >= 12) break;
	}
	if (!columns.length) return structuredClone(DEFAULT_BOARD);
	const has = (id) => typeof id === "string" && seen.has(id);
	return {
		columns,
		initialColumnId: has(b.initialColumnId) ? b.initialColumnId : columns[0].id,
		doneColumnId: has(b.doneColumnId) ? b.doneColumnId : null,
		triggerColumnId: has(b.triggerColumnId) ? b.triggerColumnId : null
	};
}
function readData(task) {
	const raw = task.ext?.[EXT_ID];
	if (!raw || typeof raw !== "object") return {};
	const out = {};
	if (typeof raw.status === "string") out.status = raw.status;
	const rec = normalizeRecurrence(raw.recurrence);
	if (rec) out.recurrence = rec;
	return out;
}
/** Coluna em que a tarefa aparece (status salvo; senão, deduzido). */
function statusOf(task, board) {
	const s = readData(task).status;
	if (s && board.columns.some((c) => c.id === s)) return s;
	return task.done && board.doneColumnId ? board.doneColumnId : board.initialColumnId;
}
function newColumnId(name, board) {
	const base = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "coluna";
	let id = base;
	for (let i = 2; board.columns.some((c) => c.id === id); i++) id = `${base}-${i}`;
	return id;
}
/**
* Monta a próxima ocorrência de uma tarefa recorrente: uma cópia completa
* (cor, tags, fixação, notificação, horário, itens desmarcados e dados de
* todas as extensões), com a data limite avançada e na coluna inicial.
*/
function buildNextOccurrence(task, board, today) {
	const rec = readData(task).recurrence;
	const base = task.dueDate ?? today;
	const anchorDay = rec.anchorDay ?? Number(base.slice(8, 10));
	const dueDate = nextDueDate(base, {
		...rec,
		anchorDay
	}, today);
	const nextRec = {
		every: rec.every,
		unit: rec.unit,
		skipPast: rec.skipPast,
		anchorDay
	};
	return {
		kind: task.kind,
		title: task.title,
		description: task.description,
		items: task.items.map((i) => ({
			id: "",
			text: i.text,
			done: false
		})),
		dueDate,
		dueTime: task.dueTime,
		pinned: task.pinned,
		color: task.color,
		tags: [...task.tags],
		notification: structuredClone(task.notification),
		ext: {
			...structuredClone(task.ext),
			[EXT_ID]: {
				status: board.initialColumnId,
				recurrence: nextRec
			}
		}
	};
}
var BoardStore = class {
	ctx;
	board = structuredClone(DEFAULT_BOARD);
	listeners = /* @__PURE__ */ new Set();
	constructor(ctx) {
		this.ctx = ctx;
	}
	async load() {
		this.board = normalizeBoard(await this.ctx.storage.get("board", DEFAULT_BOARD));
		this.emit();
	}
	get = () => this.board;
	async save(next) {
		this.board = normalizeBoard(next);
		this.emit();
		await this.ctx.storage.set("board", this.board);
	}
	subscribe = (fn) => {
		this.listeners.add(fn);
		return () => {
			this.listeners.delete(fn);
		};
	};
	emit() {
		for (const l of this.listeners) l();
	}
};
var stores = /* @__PURE__ */ new WeakMap();
function storeFor(ctx) {
	let s = stores.get(ctx);
	if (!s) {
		s = new BoardStore(ctx);
		stores.set(ctx, s);
	}
	return s;
}
function useBoard(ctx) {
	const store = storeFor(ctx);
	return useSyncExternalStore(store.subscribe, store.get);
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs
var toKebabCase = (value) => {
	if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value;
	return (value.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join("-").toLowerCase();
};
// node_modules/lucide-react/dist/esm/shared/src/utils/toLucideIconData.mjs
function toLucideIconData(iconName, iconNode, aliases = []) {
	if (iconNode == null) throw new Error("[lucide]: iconNode is required when icon name is used");
	return {
		name: toKebabCase(iconName),
		size: 24,
		node: iconNode,
		...aliases.length > 0 ? { aliases } : {}
	};
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
var toCamelCase = (string) => {
	let out = "";
	let upperNext = false;
	for (const ch of string) {
		if (ch === "-" || ch === "_" || ch <= " ") {
			upperNext = out.length > 0;
			continue;
		}
		if (out.length === 0) out += ch.toLowerCase();
		else out += upperNext ? ch.toUpperCase() : ch;
		upperNext = false;
	}
	return out;
};
// node_modules/lucide-react/dist/esm/shared/src/utils/toPascalCase.mjs
var toPascalCase = (string) => {
	const camelCase = toCamelCase(string);
	return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
};
// node_modules/lucide-react/dist/esm/shared/src/utils/mergeClasses.mjs
var mergeClasses = (...classes) => {
	const tokens = /* @__PURE__ */ new Set();
	for (const cls of classes) {
		if (typeof cls !== "string") continue;
		for (const token of cls.split(/\s+/)) if (token) tokens.add(token);
	}
	return [...tokens].join(" ");
};
// node_modules/lucide-react/dist/esm/shared/src/build/defaultAttributes.mjs
var defaultAttributes = {
	xmlns: "http://www.w3.org/2000/svg",
	width: 24,
	height: 24,
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	"stroke-width": 2,
	"stroke-linecap": "round",
	"stroke-linejoin": "round"
};
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconNode.mjs
function isDefined(value) {
	return value !== null && value !== void 0;
}
function buildLucideIconNode(icon, params = {}) {
	const attributeNames = params.attributeNames ?? {};
	const getAttributeName = (attributeName) => attributeNames[attributeName] ?? attributeName;
	const viewBoxWidth = icon.size ?? icon.width ?? defaultAttributes["width"];
	const viewBoxHeight = icon.size ?? icon.height ?? defaultAttributes["height"];
	const aliasClassNames = icon.aliases?.filter((alias) => typeof alias === "string" && alias.trim() !== "").map((alias) => `lucide-${alias}`) ?? [];
	const iconClassNames = [...icon.name ? [`lucide-${icon.name}`] : [], ...aliasClassNames];
	const classNamesFromClassName = params.className?.split(" ").filter(Boolean) ?? [];
	const className = params.includeDefaultClasses === false ? mergeClasses(...classNamesFromClassName) : mergeClasses("lucide", ...iconClassNames, ...classNamesFromClassName);
	let calculatedStrokeWidth = params.strokeWidth ?? defaultAttributes["stroke-width"];
	if (params.absoluteStrokeWidth) {
		const scaled = Number(calculatedStrokeWidth) * Number(icon.size ?? icon.width ?? defaultAttributes["width"]) / Number(params.size ?? params.width ?? defaultAttributes["width"]);
		if (Number.isFinite(scaled)) calculatedStrokeWidth = scaled;
	}
	return [
		"svg",
		{
			...Object.entries(defaultAttributes).reduce((attrs, [attrName, value]) => {
				attrs[getAttributeName(attrName)] = value;
				return attrs;
			}, {}),
			..."color" in params && params.color && { [getAttributeName("stroke")]: params.color },
			..."size" in params && isDefined(params.size) && {
				[getAttributeName("width")]: params.size,
				[getAttributeName("height")]: params.size
			},
			..."width" in params && isDefined(params.width) && { [getAttributeName("width")]: params.width },
			..."height" in params && isDefined(params.height) && { [getAttributeName("height")]: params.height },
			[getAttributeName("stroke-width")]: calculatedStrokeWidth,
			...className && { [getAttributeName("class")]: className },
			[getAttributeName("viewBox")]: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,
			...params.hasA11yProp === false ? { [getAttributeName("aria-hidden")]: "true" } : {},
			..."attributes" in params && params.attributes
		},
		icon.node.map((child) => {
			const [name, attrs, children] = child;
			const nextAttrs = params.nonScalingStroke ? {
				[getAttributeName("vector-effect")]: "non-scaling-stroke",
				...attrs
			} : attrs;
			return children ? [
				name,
				nextAttrs,
				children
			] : [name, nextAttrs];
		})
	];
}
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconForReact.mjs
function buildLucideIconForReact(icon, params = {}) {
	return buildLucideIconNode(icon, {
		...params,
		attributeNames: {
			...params.attributeNames,
			class: "className",
			"stroke-width": "strokeWidth",
			"stroke-linecap": "strokeLinecap",
			"stroke-linejoin": "strokeLinejoin",
			"vector-effect": "vectorEffect"
		}
	});
}
// node_modules/lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs
var hasA11yProp = (props) => {
	if (props == null || typeof props !== "object") return false;
	for (const prop in props) if (Object.prototype.hasOwnProperty.call(props, prop) && (prop.startsWith("aria-") || prop === "role" || prop === "title") && props[prop] != null) return true;
	return false;
};
// node_modules/lucide-react/dist/esm/context.mjs
var LucideContext = createContext({});
var useLucideContext = () => useContext(LucideContext);
// node_modules/lucide-react/dist/esm/Icon.mjs
/**
* @license lucide-react v1.97.0 - ISC
*
* This source code is licensed under the ISC license.
* See the LICENSE file in the root directory of this source tree.
*/
var Icon = forwardRef(({ color, size, width, height, strokeWidth, absoluteStrokeWidth, nonScalingStroke, className = "", children, iconNode = [], icon = {
	node: iconNode,
	aliases: [],
	size: 24
}, ...rest }, ref) => {
	const { size: contextSize = 24, strokeWidth: contextStrokeWidth = 2, absoluteStrokeWidth: contextAbsoluteStrokeWidth = false, nonScalingStroke: contextNonScalingStroke = false, color: contextColor = "currentColor", className: contextClass = "" } = useLucideContext() ?? {};
	const hasAccessibleProp = hasA11yProp(rest);
	const [name, svgAttributes, builtIconNode = []] = buildLucideIconForReact(icon, {
		color: color ?? contextColor,
		width: width ?? size ?? contextSize,
		height: height ?? size ?? contextSize,
		strokeWidth: strokeWidth ?? contextStrokeWidth,
		absoluteStrokeWidth: absoluteStrokeWidth ?? contextAbsoluteStrokeWidth,
		nonScalingStroke: nonScalingStroke ?? contextNonScalingStroke,
		className: mergeClasses(contextClass, className),
		hasA11yProp: hasAccessibleProp,
		attributes: rest
	});
	return createElement(name, {
		ref,
		...svgAttributes
	}, [...builtIconNode.map(([tag, attrs]) => createElement(tag, attrs)), ...Array.isArray(children) ? children : [children]]);
});
// node_modules/lucide-react/dist/esm/createLucideIcon.mjs
function createLucideIcon(iconDataOrName, iconNode = [], aliases = []) {
	const iconData = typeof iconDataOrName === "string" ? toLucideIconData(iconDataOrName, iconNode, aliases) : iconDataOrName;
	const Component = forwardRef(({ className, ...props }, ref) => createElement(Icon, {
		ref,
		icon: iconData,
		className,
		...props
	}));
	if (iconData.name) Component.displayName = toPascalCase(iconData.name);
	return Component;
}
// node_modules/lucide-react/dist/esm/icons/arrow-down.mjs
var __iconData$7 = {
	name: "arrow-down",
	size: 24,
	node: [["path", {
		d: "M12 5v14",
		key: "s699le"
	}], ["path", {
		d: "m19 12-7 7-7-7",
		key: "1idqje"
	}]]
};
__iconData$7.node;
var ArrowDown = createLucideIcon(__iconData$7);
// node_modules/lucide-react/dist/esm/icons/arrow-up.mjs
var __iconData$6 = {
	name: "arrow-up",
	size: 24,
	node: [["path", {
		d: "m5 12 7-7 7 7",
		key: "hav0vg"
	}], ["path", {
		d: "M12 19V5",
		key: "x0mq9r"
	}]]
};
__iconData$6.node;
var ArrowUp = createLucideIcon(__iconData$6);
// node_modules/lucide-react/dist/esm/icons/chevron-left.mjs
var __iconData$5 = {
	name: "chevron-left",
	size: 24,
	node: [["path", {
		d: "m15 18-6-6 6-6",
		key: "1wnfg3"
	}]]
};
__iconData$5.node;
var ChevronLeft = createLucideIcon(__iconData$5);
// node_modules/lucide-react/dist/esm/icons/chevron-right.mjs
var __iconData$4 = {
	name: "chevron-right",
	size: 24,
	node: [["path", {
		d: "m9 18 6-6-6-6",
		key: "mthhwq"
	}]]
};
__iconData$4.node;
var ChevronRight = createLucideIcon(__iconData$4);
// node_modules/lucide-react/dist/esm/icons/plus.mjs
var __iconData$3 = {
	name: "plus",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}], ["path", {
		d: "M12 5v14",
		key: "s699le"
	}]]
};
__iconData$3.node;
var Plus = createLucideIcon(__iconData$3);
// node_modules/lucide-react/dist/esm/icons/repeat.mjs
var __iconData$2 = {
	name: "repeat",
	size: 24,
	node: [
		["path", {
			d: "m17 2 4 4-4 4",
			key: "nntrym"
		}],
		["path", {
			d: "M3 11v-1a4 4 0 0 1 4-4h14",
			key: "84bu3i"
		}],
		["path", {
			d: "m7 22-4-4 4-4",
			key: "1wqhfi"
		}],
		["path", {
			d: "M21 13v1a4 4 0 0 1-4 4H3",
			key: "1rx37r"
		}]
	]
};
__iconData$2.node;
var Repeat = createLucideIcon(__iconData$2);
// node_modules/lucide-react/dist/esm/icons/settings-2.mjs
var __iconData$1 = {
	name: "settings-2",
	size: 24,
	node: [
		["path", {
			d: "M14 17H5",
			key: "gfn3mx"
		}],
		["path", {
			d: "M19 7h-9",
			key: "6i9tg"
		}],
		["circle", {
			cx: "17",
			cy: "17",
			r: "3",
			key: "18b49y"
		}],
		["circle", {
			cx: "7",
			cy: "7",
			r: "3",
			key: "dfmy0x"
		}]
	]
};
__iconData$1.node;
var Settings2 = createLucideIcon(__iconData$1);
// node_modules/lucide-react/dist/esm/icons/trash.mjs
var __iconData = {
	name: "trash",
	size: 24,
	node: [
		["path", {
			d: "M10 11v6",
			key: "nco0om"
		}],
		["path", {
			d: "M14 11v6",
			key: "outv1u"
		}],
		["path", {
			d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",
			key: "miytrc"
		}],
		["path", {
			d: "M3 6h18",
			key: "d0wm0j"
		}],
		["path", {
			d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
			key: "e791ji"
		}]
	],
	aliases: ["trash-2"]
};
__iconData.node;
var Trash = createLucideIcon(__iconData);
// sdk/jsx-runtime.ts
var shared = globalThis.__AUCTORITAS__;
if (!shared) throw new Error("Auctoritas: runtime JSX compartilhado não encontrado. A extensão precisa rodar dentro do app.");
var { jsx, jsxs, Fragment } = shared.jsxRuntime;
shared.jsxRuntime.jsx;
// src/ColumnsEditor.tsx
/** Edição das colunas e das regras do quadro (usado no quadro e nas configurações). */
function ColumnsEditor({ ctx }) {
	const board = useBoard(ctx);
	const store = storeFor(ctx);
	const [newName, setNewName] = useState("");
	const [names, setNames] = useState({});
	const save = (patch) => store.save({
		...board,
		...patch
	});
	const move = (i, dir) => {
		const cols = [...board.columns];
		const j = i + dir;
		if (j < 0 || j >= cols.length) return;
		[cols[i], cols[j]] = [cols[j], cols[i]];
		save({ columns: cols });
	};
	const rename = (id, name) => {
		const clean = name.trim();
		setNames((n) => {
			const { [id]: _, ...rest } = n;
			return rest;
		});
		if (!clean) return;
		save({ columns: board.columns.map((c) => c.id === id ? {
			...c,
			name: clean
		} : c) });
	};
	const remove = (id) => {
		if (board.columns.length <= 1) return;
		save({ columns: board.columns.filter((c) => c.id !== id) });
	};
	const add = () => {
		const name = newName.trim();
		if (!name || board.columns.length >= 12) return;
		save({ columns: [...board.columns, {
			id: newColumnId(name, board),
			name
		}] });
		setNewName("");
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "ext-kanban-cols-editor",
		children: [
			/* @__PURE__ */ jsx("ul", { children: board.columns.map((c, i) => /* @__PURE__ */ jsxs("li", { children: [
				/* @__PURE__ */ jsx("input", {
					"aria-label": `Nome da coluna ${c.name}`,
					value: names[c.id] ?? c.name,
					maxLength: 40,
					onChange: (e) => setNames((n) => ({
						...n,
						[c.id]: e.target.value
					})),
					onBlur: (e) => rename(c.id, e.target.value),
					onKeyDown: (e) => e.key === "Enter" && e.target.blur()
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "icon-btn small",
					"aria-label": "Mover coluna para antes",
					disabled: i === 0,
					onClick: () => move(i, -1),
					children: /* @__PURE__ */ jsx(ArrowUp, { size: 16 })
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "icon-btn small",
					"aria-label": "Mover coluna para depois",
					disabled: i === board.columns.length - 1,
					onClick: () => move(i, 1),
					children: /* @__PURE__ */ jsx(ArrowDown, { size: 16 })
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "icon-btn small",
					"aria-label": `Excluir coluna ${c.name}`,
					disabled: board.columns.length <= 1,
					onClick: () => remove(c.id),
					children: /* @__PURE__ */ jsx(Trash, { size: 16 })
				})
			] }, c.id)) }),
			board.columns.length < 12 && /* @__PURE__ */ jsxs("div", {
				className: "ext-kanban-add-col",
				children: [/* @__PURE__ */ jsx("input", {
					value: newName,
					maxLength: 40,
					placeholder: "Nova coluna",
					"aria-label": "Nome da nova coluna",
					onChange: (e) => setNewName(e.target.value),
					onKeyDown: (e) => e.key === "Enter" && add()
				}), /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "btn",
					onClick: add,
					disabled: !newName.trim(),
					children: [/* @__PURE__ */ jsx(Plus, { size: 16 }), " Adicionar"]
				})]
			}),
			/* @__PURE__ */ jsxs("label", {
				className: "field",
				children: [/* @__PURE__ */ jsx("span", { children: "Coluna inicial das tarefas novas" }), /* @__PURE__ */ jsx("select", {
					value: board.initialColumnId,
					onChange: (e) => save({ initialColumnId: e.target.value }),
					children: board.columns.map((c) => /* @__PURE__ */ jsx("option", {
						value: c.id,
						children: c.name
					}, c.id))
				})]
			}),
			/* @__PURE__ */ jsxs("label", {
				className: "field",
				children: [
					/* @__PURE__ */ jsx("span", { children: "Coluna das concluídas" }),
					/* @__PURE__ */ jsxs("select", {
						value: board.doneColumnId ?? "",
						onChange: (e) => save({ doneColumnId: e.target.value || null }),
						children: [/* @__PURE__ */ jsx("option", {
							value: "",
							children: "Nenhuma (concluir não move a tarefa)"
						}), board.columns.map((c) => /* @__PURE__ */ jsx("option", {
							value: c.id,
							children: c.name
						}, c.id))]
					}),
					/* @__PURE__ */ jsx("small", {
						className: "muted",
						children: "Mover para ela conclui a tarefa; concluir a tarefa a move para ela."
					})
				]
			}),
			/* @__PURE__ */ jsxs("label", {
				className: "field",
				children: [/* @__PURE__ */ jsx("span", { children: "Recorrência: gerar a próxima também ao entrar em" }), /* @__PURE__ */ jsxs("select", {
					value: board.triggerColumnId ?? "",
					onChange: (e) => save({ triggerColumnId: e.target.value || null }),
					children: [/* @__PURE__ */ jsx("option", {
						value: "",
						children: "Só quando a tarefa for concluída"
					}), board.columns.map((c) => /* @__PURE__ */ jsx("option", {
						value: c.id,
						children: c.name
					}, c.id))]
				})]
			})
		]
	});
}
// src/KanbanSection.tsx
function todayStr$1() {
	const d = /* @__PURE__ */ new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function br(date) {
	const [y, m, d] = date.split("-");
	return `${d}/${m}/${y}`;
}
/** Seção "Kanban e recorrência" no editor da tarefa. */
function KanbanSection({ ctx, task, draft, data, setData }) {
	const board = useBoard(ctx);
	const current = { ...readData({
		...draft,
		ext: { kanban: data }
	}) };
	const status = current.status && board.columns.some((c) => c.id === current.status) ? current.status : statusOf({
		...draft,
		ext: { kanban: data }
	}, board);
	const rec = current.recurrence;
	const update = (patch) => {
		const next = {
			...current,
			status,
			...patch
		};
		if (!next.recurrence) delete next.recurrence;
		setData(next);
	};
	const setRec = (patch) => update({ recurrence: normalizeRecurrence({
		...rec ?? {
			every: 1,
			unit: "week",
			skipPast: true
		},
		...patch
	}) });
	const preview = rec && nextDueDate(draft.dueDate ?? todayStr$1(), {
		...rec,
		anchorDay: rec.anchorDay
	}, todayStr$1());
	return /* @__PURE__ */ jsxs("div", {
		className: "ext-kanban-section",
		children: [
			/* @__PURE__ */ jsxs("label", {
				className: "field",
				children: [/* @__PURE__ */ jsx("span", { children: "Coluna" }), /* @__PURE__ */ jsx("select", {
					value: status,
					onChange: (e) => update({ status: e.target.value }),
					children: board.columns.map((c) => /* @__PURE__ */ jsx("option", {
						value: c.id,
						children: c.name
					}, c.id))
				})]
			}),
			/* @__PURE__ */ jsxs("label", {
				className: "switch-row",
				children: [/* @__PURE__ */ jsxs("span", { children: [/* @__PURE__ */ jsx("strong", { children: "Repetir esta tarefa" }), /* @__PURE__ */ jsxs("small", {
					className: "muted",
					children: [
						"A próxima é criada quando esta for concluída",
						board.triggerColumnId ? ` ou entrar em “${board.columns.find((c) => c.id === board.triggerColumnId)?.name}”` : "",
						"."
					]
				})] }), /* @__PURE__ */ jsx("input", {
					type: "checkbox",
					role: "switch",
					checked: !!rec,
					onChange: (e) => e.target.checked ? setRec({}) : update({ recurrence: void 0 })
				})]
			}),
			rec && /* @__PURE__ */ jsxs(Fragment, { children: [
				/* @__PURE__ */ jsxs("div", {
					className: "ext-kanban-rec-row",
					children: [
						/* @__PURE__ */ jsx("span", { children: "A cada" }),
						/* @__PURE__ */ jsx("input", {
							type: "number",
							inputMode: "numeric",
							min: 1,
							max: 999,
							"aria-label": "Intervalo",
							value: rec.every,
							onChange: (e) => setRec({ every: Number(e.target.value) })
						}),
						/* @__PURE__ */ jsx("select", {
							"aria-label": "Unidade",
							value: rec.unit,
							onChange: (e) => setRec({
								unit: e.target.value,
								anchorDay: void 0
							}),
							children: Object.keys(UNIT_LABELS).map((u) => /* @__PURE__ */ jsx("option", {
								value: u,
								children: rec.every === 1 ? UNIT_LABELS[u].one : UNIT_LABELS[u].many
							}, u))
						})
					]
				}),
				/* @__PURE__ */ jsxs("label", {
					className: "ext-kanban-check",
					children: [/* @__PURE__ */ jsx("input", {
						type: "checkbox",
						checked: rec.skipPast,
						onChange: (e) => setRec({ skipPast: e.target.checked })
					}), "Se a próxima data já tiver passado, pular para a próxima futura"]
				}),
				/* @__PURE__ */ jsx("p", {
					className: "hint-line muted",
					children: rec.spawnedTaskId ? "A próxima ocorrência desta tarefa já foi criada." : draft.dueDate ? `Próxima data limite: ${br(preview)} (contada a partir da data limite, não do dia em que concluir).` : `Sem data limite: a próxima será contada a partir do dia em que concluir (hoje seria ${br(preview)}).`
				}),
				!task && /* @__PURE__ */ jsx("p", {
					className: "hint-line muted",
					children: "A tarefa repetida leva tudo desta: cor, tags, itens, notificação e outras extensões."
				})
			] })
		]
	});
}
// src/KanbanView.tsx
var MONTHS = [
	"jan",
	"fev",
	"mar",
	"abr",
	"mai",
	"jun",
	"jul",
	"ago",
	"set",
	"out",
	"nov",
	"dez"
];
function today() {
	const d = /* @__PURE__ */ new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dueLabel(task) {
	if (!task.dueDate) return null;
	const [, m, d] = task.dueDate.split("-").map(Number);
	const t = today();
	const text = `${d} ${MONTHS[m - 1]}${task.dueTime ? ` ${task.dueTime}` : ""}`;
	if (task.done) return {
		text,
		tone: ""
	};
	if (task.dueDate < t) return {
		text: `Atrasada · ${text}`,
		tone: "overdue"
	};
	if (task.dueDate === t) return {
		text: `Hoje${task.dueTime ? ` ${task.dueTime}` : ""}`,
		tone: "today"
	};
	return {
		text,
		tone: ""
	};
}
async function moveTo(ctx, task, columnId) {
	const data = readData(task);
	if (data.status === columnId) return;
	await ctx.tasks.setData(task.id, {
		...data,
		status: columnId
	});
}
function KanbanView({ ctx, tasks, openTask, createTask }) {
	const board = useBoard(ctx);
	const [editing, setEditing] = useState(false);
	const [dragOver, setDragOver] = useState(null);
	const byColumn = useMemo(() => {
		const map = new Map(board.columns.map((c) => [c.id, []]));
		for (const t of tasks) map.get(statusOf(t, board))?.push(t);
		for (const list of map.values()) list.sort((a, b) => Number(b.pinned) - Number(a.pinned));
		return map;
	}, [tasks, board]);
	const onDrop = (e, columnId) => {
		e.preventDefault();
		setDragOver(null);
		const id = e.dataTransfer.getData("text/plain");
		const task = tasks.find((t) => t.id === id);
		if (task) moveTo(ctx, task, columnId);
	};
	return /* @__PURE__ */ jsxs("div", {
		className: "ext-kanban",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "ext-kanban-bar",
				children: [/* @__PURE__ */ jsxs("span", {
					className: "muted tiny",
					children: [
						tasks.length,
						" ",
						tasks.length === 1 ? "tarefa" : "tarefas"
					]
				}), /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "btn ghost",
					"aria-expanded": editing,
					onClick: () => setEditing((v) => !v),
					children: [
						/* @__PURE__ */ jsx(Settings2, { size: 16 }),
						" ",
						editing ? "Fechar" : "Colunas"
					]
				})]
			}),
			editing && /* @__PURE__ */ jsx("div", {
				className: "settings-card ext-kanban-editor",
				children: /* @__PURE__ */ jsx(ColumnsEditor, { ctx })
			}),
			/* @__PURE__ */ jsx("div", {
				className: "ext-kanban-board",
				children: board.columns.map((col, ci) => {
					const list = byColumn.get(col.id) ?? [];
					return /* @__PURE__ */ jsxs("section", {
						className: `ext-kanban-col${dragOver === col.id ? " drag-over" : ""}`,
						"aria-label": col.name,
						onDragOver: (e) => {
							e.preventDefault();
							setDragOver(col.id);
						},
						onDragLeave: () => setDragOver((v) => v === col.id ? null : v),
						onDrop: (e) => onDrop(e, col.id),
						children: [/* @__PURE__ */ jsxs("header", { children: [/* @__PURE__ */ jsxs("h3", { children: [
							col.name,
							" ",
							/* @__PURE__ */ jsx("span", {
								className: "count",
								children: list.length
							})
						] }), /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "icon-btn small",
							"aria-label": `Nova tarefa em ${col.name}`,
							onClick: () => createTask({ ext: { [EXT_ID]: { status: col.id } } }),
							children: /* @__PURE__ */ jsx(Plus, { size: 18 })
						})] }), /* @__PURE__ */ jsxs("ul", { children: [list.map((t) => {
							const due = dueLabel(t);
							const rec = readData(t).recurrence;
							const doneItems = t.items.filter((i) => i.done).length;
							return /* @__PURE__ */ jsxs("li", {
								className: `ext-kanban-card${t.color ? ` c-${t.color}` : ""}${t.done ? " done" : ""}`,
								draggable: true,
								onDragStart: (e) => e.dataTransfer.setData("text/plain", t.id),
								children: [/* @__PURE__ */ jsxs("button", {
									type: "button",
									className: "ext-kanban-card-body",
									onClick: () => openTask(t.id),
									children: [/* @__PURE__ */ jsxs("span", {
										className: "ext-kanban-title",
										children: [t.pinned && /* @__PURE__ */ jsx("span", {
											"aria-label": "Fixada",
											children: "📌 "
										}), t.title]
									}), /* @__PURE__ */ jsxs("span", {
										className: "ext-kanban-meta",
										children: [
											due && /* @__PURE__ */ jsx("span", {
												className: `chip due ${due.tone}`,
												children: due.text
											}),
											t.kind === "checklist" && t.items.length > 0 && /* @__PURE__ */ jsxs("span", {
												className: "chip",
												children: [
													doneItems,
													"/",
													t.items.length
												]
											}),
											rec && /* @__PURE__ */ jsxs("span", {
												className: "chip",
												title: describeRecurrence(rec),
												children: [
													/* @__PURE__ */ jsx(Repeat, {
														size: 12,
														"aria-hidden": "true"
													}),
													" ",
													describeRecurrence(rec)
												]
											}),
											t.tags.slice(0, 3).map((tag) => /* @__PURE__ */ jsxs("span", {
												className: "chip tag",
												children: ["#", tag]
											}, tag))
										]
									})]
								}), /* @__PURE__ */ jsxs("div", {
									className: "ext-kanban-move",
									children: [
										/* @__PURE__ */ jsx("button", {
											type: "button",
											className: "icon-btn small",
											"aria-label": "Mover para a coluna anterior",
											disabled: ci === 0,
											onClick: () => moveTo(ctx, t, board.columns[ci - 1].id),
											children: /* @__PURE__ */ jsx(ChevronLeft, { size: 18 })
										}),
										/* @__PURE__ */ jsx("select", {
											"aria-label": "Mover para a coluna",
											value: col.id,
											onChange: (e) => moveTo(ctx, t, e.target.value),
											children: board.columns.map((c) => /* @__PURE__ */ jsx("option", {
												value: c.id,
												children: c.name
											}, c.id))
										}),
										/* @__PURE__ */ jsx("button", {
											type: "button",
											className: "icon-btn small",
											"aria-label": "Mover para a próxima coluna",
											disabled: ci === board.columns.length - 1,
											onClick: () => moveTo(ctx, t, board.columns[ci + 1].id),
											children: /* @__PURE__ */ jsx(ChevronRight, { size: 18 })
										})
									]
								})]
							}, t.id);
						}), list.length === 0 && /* @__PURE__ */ jsx("li", {
							className: "ext-kanban-empty muted tiny",
							children: "Nenhuma tarefa"
						})] })]
					}, col.id);
				})
			})
		]
	});
}
var extension_default = {
	id: "kanban",
	name: "Kanban e recorrência",
	version: "1.0.0",
	description: "Quadro Kanban com colunas configuráveis e tarefas recorrentes, que se recriam ao serem concluídas.",
	author: "bryanbgk",
	apiVersion: 1,
	repository: "https://github.com/bryanbgk/auctoritas-ext-kanban"
};
// src/index.tsx
function todayStr() {
	const d = /* @__PURE__ */ new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/**
* Reage a cada alteração de tarefa:
* 1. mantém coluna ⇄ "concluída" em sincronia (se houver coluna de concluídas);
* 2. gera a próxima ocorrência de tarefas recorrentes ao concluir (ou ao
*    entrar na coluna-gatilho), uma única vez por tarefa.
* Exportado para os testes.
*/
async function handleTaskUpdated(ctx, taskId, previous, spawning, today = todayStr()) {
	const task = await ctx.tasks.get(taskId);
	if (!task) return;
	const board = storeFor(ctx).get();
	const data = readData(task);
	const prevStatus = statusOf(previous, board);
	let status = statusOf(task, board);
	let statusChanged = false;
	let donePatch;
	if (task.done && !previous.done && board.doneColumnId && status !== board.doneColumnId) {
		status = board.doneColumnId;
		statusChanged = true;
	} else if (!task.done && previous.done && status === board.doneColumnId) {
		status = board.initialColumnId;
		statusChanged = true;
	} else if (status !== prevStatus && board.doneColumnId) {
		if (status === board.doneColumnId && !task.done) donePatch = true;
		else if (prevStatus === board.doneColumnId && task.done) donePatch = false;
	}
	let next = { ...data };
	const rec = data.recurrence;
	const becameDone = task.done && !previous.done || donePatch === true;
	const enteredTrigger = !!board.triggerColumnId && status === board.triggerColumnId && prevStatus !== board.triggerColumnId;
	if (rec && !rec.spawnedTaskId && !spawning.has(task.id) && (becameDone || enteredTrigger)) {
		spawning.add(task.id);
		const created = await ctx.tasks.create(buildNextOccurrence(task, board, today));
		next = {
			...next,
			recurrence: {
				...rec,
				spawnedTaskId: created.id
			}
		};
		statusChanged = true;
		ctx.log("próxima ocorrência criada", created.id, created.dueDate);
	}
	if (!statusChanged && donePatch === void 0) return;
	next.status = status;
	if (donePatch !== void 0) await ctx.tasks.update(task.id, {
		done: donePatch,
		ext: { [EXT_ID]: next }
	});
	else await ctx.tasks.setData(task.id, next);
}
var src_default = defineExtension({
	manifest: {
		id: extension_default.id,
		name: extension_default.name,
		version: extension_default.version,
		description: extension_default.description,
		author: extension_default.author,
		apiVersion: 1
	},
	async activate(ctx) {
		const store = storeFor(ctx);
		await store.load();
		let queue = Promise.resolve();
		const enqueue = (fn) => {
			queue = queue.then(fn).catch((err) => console.error("[ext:kanban]", err));
		};
		const spawning = /* @__PURE__ */ new Set();
		ctx.events.on("task.created", ({ task }) => enqueue(async () => {
			if (readData(task).status) return;
			const fresh = await ctx.tasks.get(task.id);
			if (!fresh || readData(fresh).status) return;
			const board = store.get();
			await ctx.tasks.setData(fresh.id, {
				...readData(fresh),
				status: fresh.done && board.doneColumnId ? board.doneColumnId : board.initialColumnId
			});
		}));
		ctx.events.on("task.updated", ({ task, previous }) => enqueue(() => handleTaskUpdated(ctx, task.id, previous, spawning)));
		ctx.contribute.view({
			id: "quadro",
			title: "Kanban",
			component: KanbanView
		});
		const Section = (props) => /* @__PURE__ */ jsx(KanbanSection, {
			...props,
			ctx
		});
		ctx.contribute.editorSection({
			id: "kanban",
			title: "Kanban e recorrência",
			order: 20,
			component: Section
		});
		ctx.contribute.settingsSection({
			id: "colunas",
			title: "Kanban: colunas e regras",
			component: ({ ctx: c }) => /* @__PURE__ */ jsx(ColumnsEditor, { ctx: c })
		});
		ctx.contribute.cardBadge((task) => {
			const board = store.get();
			const badges = [];
			const status = statusOf(task, board);
			if (status !== board.initialColumnId && status !== board.doneColumnId) {
				const col = board.columns.find((c) => c.id === status);
				if (col) badges.push({
					label: col.name,
					tone: "info",
					emoji: "▦"
				});
			}
			const rec = readData(task).recurrence;
			if (rec && !task.done) badges.push({
				label: describeRecurrence(rec),
				emoji: "🔁"
			});
			return badges;
		});
	}
});
export { src_default as default, handleTaskUpdated };
