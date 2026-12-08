/** Añadir elementos, propiedades de lo seleccionado y lista de capas. */
import { useRef, type ReactNode, type RefObject } from "react";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  CalendarDays,
  Copy,
  Eye,
  EyeOff,
  ImageIcon,
  Lock,
  LockOpen,
  Minus,
  Square,
  Stamp,
  Table2,
  Trash2,
  Type,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Button, Field, Input, Textarea } from "../../../../components/ui";
import { IMAGENES_ADMITIDAS } from "../../../../lib/imagen";
import { VARIABLES } from "../../diseno/contenido";
import {
  borrarElemento,
  buscarElemento,
  cajaZona,
  cambiarElemento,
  cambiarProps,
  MAX_ELEMENTOS,
  ordenarElemento,
  porCapas,
  TAM_MIN,
  ZONA,
  type Orden,
} from "../../diseno/edicion";
import type { Colores, Diseno, Elemento, NombrePagina, TipoElemento } from "../../diseno/esquema";
import { CampoAlinear, CampoColor, CampoNumero, Deslizador, Opciones, Seccion } from "./campos";

const TIPOS: Record<TipoElemento, { nombre: string; icono: LucideIcon }> = {
  texto: { nombre: "Texto", icono: Type },
  imagen: { nombre: "Imagen", icono: ImageIcon },
  forma: { nombre: "Forma", icono: Square },
  logo: { nombre: "Logo", icono: Stamp },
  datosEmisor: { nombre: "Tus datos", icono: UserRound },
  datosCliente: { nombre: "Cliente", icono: UsersRound },
  meta: { nombre: "Número y fechas", icono: CalendarDays },
};

function nombreCapa(e: Elemento): string {
  if (e.tipo === "texto") return e.props.texto.replace(/\s+/g, " ").trim() || "Texto vacío";
  if (e.tipo === "forma" && Math.min(e.w, e.h) <= 2) return "Línea";
  return TIPOS[e.tipo].nombre;
}

/** Lo que se añade con un botón. La imagen va aparte, porque antes hay que elegir el archivo. */
export type Anadir = Exclude<TipoElemento, "imagen"> | "linea";

interface Props {
  diseno: Diseno;
  pagina: NombrePagina;
  colores: Colores;
  sel: string | null;
  onSel: (id: string | null) => void;
  /** `grupo` junta los cambios seguidos del mismo control en un solo paso de deshacer. */
  onCambio: (d: Diseno, grupo?: string) => void;
  onAnadir: (que: Anadir) => void;
  /** Con `id`, cambia la imagen de ese elemento; sin él, añade uno nuevo. */
  onImagen: (archivo: File, id?: string) => void;
  onDuplicar: () => void;
  campoTexto: RefObject<HTMLTextAreaElement | null>;
}

export function PanelElementos(p: Props) {
  const { diseno, pagina, sel, onSel, onCambio } = p;
  const elementos = diseno.paginas[pagina].elementos;
  const elemento = buscarElemento(diseno, pagina, sel);
  const conZona = cajaZona(diseno, pagina) !== null;
  const lleno = elementos.length >= MAX_ELEMENTOS;
  const boton = (que: Anadir, nombre: string, Icono: LucideIcon) => (
    <button type="button" disabled={lleno} onClick={() => p.onAnadir(que)} className={ANADIR}>
      <Icono className="h-4 w-4" /> {nombre}
    </button>
  );

  return (
    <>
      <Seccion titulo="Añadir">
        <div className="grid grid-cols-4 gap-1.5">
          {boton("texto", "Texto", Type)}
          <ElegirImagen disabled={lleno} className={ANADIR} onElegir={(f) => p.onImagen(f)}>
            <ImageIcon className="h-4 w-4" /> Imagen
          </ElegirImagen>
          {boton("forma", "Forma", Square)}
          {boton("linea", "Línea", Minus)}
          {boton("logo", "Logo", Stamp)}
          {boton("datosEmisor", "Tus datos", UserRound)}
          {boton("datosCliente", "Cliente", UsersRound)}
          {boton("meta", "Nº, fechas", CalendarDays)}
        </div>
      </Seccion>

      {elemento && <Propiedades key={elemento.id} {...p} e={elemento} />}
      {sel === ZONA && conZona && (
        <Seccion titulo="Contenido del presupuesto">
          <p className="text-xs text-zinc-500">
            La tabla, los totales, las notas y las condiciones. Mueve o estira el recuadro para decidir dónde van. Los lados y el borde inferior valen para todas las hojas.
            El estilo está en la pestaña Tema.
          </p>
        </Seccion>
      )}

      <Seccion titulo="Capas">
        <ul className="-mx-2 space-y-0.5">
          {conZona && (
            <li>
              <button type="button" aria-pressed={sel === ZONA} onClick={() => onSel(ZONA)} className={capa(sel === ZONA)}>
                <Table2 className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">Contenido del presupuesto</span>
              </button>
            </li>
          )}
          {porCapas(elementos)
            .reverse()
            .map((e) => {
              const Icono = TIPOS[e.tipo].icono;
              const nombre = nombreCapa(e);
              return (
                <li key={e.id} className="group flex items-center">
                  <button type="button" aria-pressed={sel === e.id} onClick={() => onSel(e.id)} className={`${capa(sel === e.id)} ${e.oculto ? "opacity-50" : ""}`}>
                    <Icono className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{nombre}</span>
                  </button>
                  <Interruptor
                    activo={!!e.bloqueado}
                    nombre={`${e.bloqueado ? "Desbloquear" : "Bloquear"} ${nombre}`}
                    onClick={() => onCambio(cambiarElemento(diseno, pagina, e.id, { bloqueado: !e.bloqueado }))}
                  >
                    {e.bloqueado ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                  </Interruptor>
                  <Interruptor
                    activo={!!e.oculto}
                    nombre={`${e.oculto ? "Mostrar" : "Ocultar"} ${nombre}`}
                    onClick={() => onCambio(cambiarElemento(diseno, pagina, e.id, { oculto: !e.oculto }))}
                  >
                    {e.oculto ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Interruptor>
                </li>
              );
            })}
        </ul>
        {!elementos.length && <p className="mt-1 text-xs text-zinc-500">Esta hoja no tiene elementos.</p>}
      </Seccion>
    </>
  );
}

const ANADIR =
  "flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-zinc-200 px-1 py-2 text-[11px] leading-tight whitespace-nowrap hover:border-marca-500 disabled:opacity-50 dark:border-zinc-700";

const capa = (activa: boolean) =>
  `flex w-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs ${
    activa ? "bg-marca-50 text-marca-700 dark:bg-marca-500/20 dark:text-marca-100" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
  }`;

/** Botón de bloquear u ocultar: solo se ve al pasar por encima, salvo que esté activo. */
function Interruptor({ activo, nombre, onClick, children }: { activo: boolean; nombre: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={nombre}
      title={nombre}
      onClick={onClick}
      className={`shrink-0 rounded p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 ${activo ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"}`}
    >
      {children}
    </button>
  );
}

function ElegirImagen({ onElegir, className, disabled, children }: { onElegir: (f: File) => void; className: string; disabled?: boolean; children: ReactNode }) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" disabled={disabled} className={className} onClick={() => campo.current?.click()}>
        {children}
      </button>
      <input
        ref={campo}
        type="file"
        accept={IMAGENES_ADMITIDAS}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onElegir(f);
        }}
      />
    </>
  );
}

function Propiedades({ e, diseno, pagina, colores, onSel, onCambio, onImagen, onDuplicar, campoTexto }: Props & { e: Elemento }) {
  const caja = (c: Partial<Pick<Elemento, "x" | "y" | "w" | "h" | "rot">>) => onCambio(cambiarElemento(diseno, pagina, e.id, c), `${e.id}:${Object.keys(c)}`);
  const props = (c: Record<string, unknown>) => onCambio(cambiarProps(diseno, pagina, e.id, c), `${e.id}:${Object.keys(c)}`);
  const orden = (o: Orden) => onCambio(ordenarElemento(diseno, pagina, e.id, o));
  const accion = (nombre: string, Icono: LucideIcon, onClick: () => void, disabled = false) => (
    <Button variante="fantasma" tamano="sm" icono={Icono} aria-label={nombre} title={nombre} onClick={onClick} disabled={disabled} className="!px-2" />
  );

  const insertarVariable = (clave: string) => {
    if (e.tipo !== "texto") return;
    const campo = campoTexto.current;
    const [a, b] = campo ? [campo.selectionStart, campo.selectionEnd] : [e.props.texto.length, e.props.texto.length];
    props({ texto: `${e.props.texto.slice(0, a)}{${clave}}${e.props.texto.slice(b)}` });
    requestAnimationFrame(() => {
      campo?.focus();
      campo?.setSelectionRange(a + clave.length + 2, a + clave.length + 2);
    });
  };

  return (
    <Seccion titulo={TIPOS[e.tipo].nombre}>
      <div className="-mx-2 mb-3 flex">
        {accion("Traer al frente", ArrowUpToLine, () => orden("frente"))}
        {accion("Adelantar", ArrowUp, () => orden("adelante"))}
        {accion("Retrasar", ArrowDown, () => orden("atras"))}
        {accion("Enviar al fondo", ArrowDownToLine, () => orden("fondo"))}
        <span className="flex-1" />
        {accion("Duplicar (Ctrl+D)", Copy, onDuplicar)}
        {accion(
          "Borrar (Supr)",
          Trash2,
          () => {
            onCambio(borrarElemento(diseno, pagina, e.id));
            onSel(null);
          },
          e.bloqueado,
        )}
      </div>
      {e.bloqueado && <p className="mb-3 text-xs text-zinc-500">Bloqueado: no se mueve ni se borra. Quita el candado en Capas.</p>}
      <div className="space-y-4">
        {e.tipo === "texto" && (
          <>
            <div>
              <Field etiqueta="Texto">
                <Textarea ref={campoTexto} rows={3} maxLength={5000} value={e.props.texto} onChange={(ev) => props({ texto: ev.target.value })} />
              </Field>
              <div className="mt-2 flex flex-wrap gap-1">
                {VARIABLES.map((v) => (
                  <button
                    key={v.clave}
                    type="button"
                    title={`Insertar: ${v.descripcion}`}
                    onClick={() => insertarVariable(v.clave)}
                    className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] hover:bg-marca-100 dark:bg-zinc-800 dark:hover:bg-marca-700"
                  >
                    {`{${v.clave}}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <CampoNumero etiqueta="Tamaño (pt)" valor={e.props.tam} min={5} max={120} onCambio={(tam) => props({ tam })} />
              <CampoNumero etiqueta="Interlineado" valor={e.props.interlineado} min={0.8} max={3} paso={0.1} onCambio={(interlineado) => props({ interlineado })} />
              <Opciones
                etiqueta="Fuente"
                valor={e.props.fuente}
                onCambio={(fuente) => props({ fuente })}
                opciones={[
                  { valor: "texto", nombre: "Texto" },
                  { valor: "titulos", nombre: "Títulos" },
                ]}
              />
              <Opciones
                etiqueta="Grosor"
                valor={e.props.negrita ? "si" : "no"}
                onCambio={(v) => props({ negrita: v === "si" })}
                opciones={[
                  { valor: "no", nombre: "Normal" },
                  { valor: "si", nombre: "Negrita" },
                ]}
              />
            </div>
            {e.props.tam >= 14 && <p className="text-xs text-zinc-500">Si el texto no cabe en su recuadro, se reduce solo. Agranda el recuadro para que salga a su tamaño.</p>}
          </>
        )}
        {e.tipo === "imagen" && (
          <>
            <ElegirImagen className={`${ANADIR} w-full !flex-row justify-center !text-xs`} onElegir={(f) => onImagen(f, e.id)}>
              <ImageIcon className="h-4 w-4" /> {e.props.ruta ? "Cambiar imagen" : "Elegir imagen"}
            </ElegirImagen>
            <Opciones
              etiqueta="Encaje"
              valor={e.props.ajuste}
              onCambio={(ajuste) => props({ ajuste })}
              opciones={[
                { valor: "cubrir", nombre: "Cubrir" },
                { valor: "contener", nombre: "Entera" },
              ]}
            />
          </>
        )}
        {(e.tipo === "imagen" || e.tipo === "forma") && (
          <div className="grid grid-cols-2 gap-3">
            <Deslizador etiqueta="Opacidad" valor={Math.round(e.props.opacidad * 100)} min={0} max={100} paso={5} unidad="%" onCambio={(v) => props({ opacidad: v / 100 })} />
            <Deslizador etiqueta="Esquinas" valor={e.props.radio} min={0} max={30} paso={1} unidad="mm" onCambio={(radio) => props({ radio })} />
          </div>
        )}
        {(e.tipo === "datosEmisor" || e.tipo === "datosCliente" || e.tipo === "meta") && (
          <Field etiqueta="Rótulo" ayuda="Los datos salen de la app. Déjalo vacío para no poner rótulo.">
            <Input value={e.props.rotulo} maxLength={40} onChange={(ev) => props({ rotulo: ev.target.value })} />
          </Field>
        )}
        {e.tipo === "logo" && (
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={e.props.blanco} onChange={(ev) => props({ blanco: ev.target.checked })} className="mt-0.5 accent-marca-600" />
            En blanco, para ponerlo sobre un color oscuro
          </label>
        )}
        {e.tipo !== "imagen" && (
          <CampoColor etiqueta={e.tipo === "logo" ? "Color del nombre, si no hay logo" : "Color"} valor={e.props.color} colores={colores} onCambio={(color) => props({ color })} />
        )}
        {(e.tipo === "datosEmisor" || e.tipo === "datosCliente" || e.tipo === "meta") && (
          <CampoColor etiqueta="Color suave" valor={e.props.colorSuave} colores={colores} onCambio={(colorSuave) => props({ colorSuave })} />
        )}
        {"alinear" in e.props && e.tipo !== "meta" && <CampoAlinear valor={e.props.alinear} onCambio={(alinear) => props({ alinear })} />}
        {!e.bloqueado && (
          <div className="grid grid-cols-3 gap-2">
            <CampoNumero etiqueta="X (mm)" valor={e.x} min={-210} max={205} onCambio={(x) => caja({ x })} />
            <CampoNumero etiqueta="Y (mm)" valor={e.y} min={-297} max={292} onCambio={(y) => caja({ y })} />
            <CampoNumero etiqueta="Giro (°)" valor={e.rot ?? 0} min={-360} max={360} onCambio={(rot) => caja({ rot })} />
            <CampoNumero etiqueta="Ancho (mm)" valor={e.w} min={TAM_MIN} max={420} onCambio={(w) => caja({ w })} />
            <CampoNumero etiqueta="Alto (mm)" valor={e.h} min={TAM_MIN} max={594} onCambio={(h) => caja({ h })} />
          </div>
        )}
      </div>
    </Seccion>
  );
}
