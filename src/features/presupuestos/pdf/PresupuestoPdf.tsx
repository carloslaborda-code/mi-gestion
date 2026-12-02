/**
 * PDF del presupuesto (@react-pdf/renderer). Se carga solo al exportar.
 * Usa Helvetica (incluida en el PDF estándar), que cubre acentos, ñ y €.
 */
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatEuros, formatFecha } from "../../../lib/format";
import { formatIban, formatTelefono } from "../../../lib/validacion";
import type { DatosEmisor } from "../../ajustes/datos";
import { importeLinea, totalesPresupuesto, type Totales } from "../calculos";
import { validoHasta } from "../logic";
import type { Linea, Presupuesto } from "../types";

export interface ClientePdf {
  nombre_negocio: string;
  persona_contacto: string | null;
  email: string | null;
  telefono: string | null;
  zona: string | null;
}

export interface DatosPdf {
  presupuesto: Presupuesto;
  lineas: Linea[];
  cliente: ClientePdf;
  emisor: DatosEmisor;
}

const MARCA = "#4338ca"; // marca-700 de la app
const TINTA = "#18181b";
const SUAVE = "#71717a";
const LINEA = "#e4e4e7";

const s = StyleSheet.create({
  pagina: { paddingTop: 40, paddingBottom: 64, paddingHorizontal: 44, fontSize: 9.5, color: TINTA, fontFamily: "Helvetica", lineHeight: 1.35 },
  cabecera: { flexDirection: "row", justifyContent: "space-between", marginBottom: 22 },
  logo: { height: 54, maxWidth: 160, objectFit: "contain", objectPosition: "left", alignSelf: "flex-start", marginBottom: 8 },
  emisorNombre: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  suave: { color: SUAVE },
  titulo: { fontSize: 20, fontFamily: "Helvetica-Bold", color: MARCA, textAlign: "right", letterSpacing: 1, marginBottom: 4 },
  meta: { flexDirection: "row", justifyContent: "flex-end", marginTop: 2 },
  metaEtiqueta: { color: SUAVE, width: 70, textAlign: "right", marginRight: 8 },
  metaValor: { width: 70, textAlign: "right", fontFamily: "Helvetica-Bold" },
  cliente: { marginBottom: 20, padding: 12, backgroundColor: "#f4f4f5", borderRadius: 4 },
  etiquetaSeccion: { fontSize: 8, color: SUAVE, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 },
  clienteNombre: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  grupo: { marginBottom: 14 },
  grupoTitulo: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginBottom: 6, color: MARCA },
  filaCab: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: TINTA, paddingBottom: 4, color: SUAVE, fontSize: 8 },
  fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINEA, paddingVertical: 5 },
  cConcepto: { flex: 1, paddingRight: 8 },
  cCant: { width: 40, textAlign: "right" },
  cPrecio: { width: 70, textAlign: "right" },
  cDto: { width: 40, textAlign: "right" },
  cImporte: { width: 78, textAlign: "right" },
  totales: { alignSelf: "flex-end", width: 228, marginTop: 8 },
  filaTotal: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  filaTotalFinal: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: TINTA,
    marginTop: 4,
    paddingTop: 5,
    fontFamily: "Helvetica-Bold",
    fontSize: 11,
  },
  texto: { marginBottom: 12 },
  pieTexto: { position: "absolute", left: 44, right: 130, bottom: 26, fontSize: 7.5, color: SUAVE },
  pieNumero: { position: "absolute", right: 44, bottom: 26, width: 80, fontSize: 7.5, color: SUAVE, textAlign: "right" },
  pieLinea: { position: "absolute", left: 44, right: 44, bottom: 40, borderTopWidth: 0.5, borderTopColor: LINEA },
});

const fmtNum = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

function TablaGrupo({ titulo, lineas, totales, mensual }: { titulo: string; lineas: Linea[]; totales: Totales; mensual: boolean }) {
  const hayDto = lineas.some((l) => l.descuento_pct > 0);
  return (
    <View style={s.grupo} wrap={false}>
      <Text style={s.grupoTitulo}>{titulo}</Text>
      <View style={s.filaCab}>
        <Text style={s.cConcepto}>Concepto</Text>
        <Text style={s.cCant}>Cant.</Text>
        <Text style={s.cPrecio}>Precio</Text>
        {hayDto && <Text style={s.cDto}>Dto.</Text>}
        <Text style={s.cImporte}>Importe</Text>
      </View>
      {lineas.map((l, i) => (
        <View key={i} style={s.fila}>
          <Text style={s.cConcepto}>{l.concepto}</Text>
          <Text style={s.cCant}>{fmtNum(l.cantidad)}</Text>
          <Text style={s.cPrecio}>{formatEuros(l.precio_unitario_cent)}</Text>
          {hayDto && <Text style={s.cDto}>{l.descuento_pct ? `${fmtNum(l.descuento_pct)} %` : ""}</Text>}
          <Text style={s.cImporte}>{formatEuros(importeLinea(l))}</Text>
        </View>
      ))}
      <View style={s.totales}>
        <View style={s.filaTotal}>
          <Text style={s.suave}>Base imponible</Text>
          <Text>{formatEuros(totales.base_cent)}</Text>
        </View>
        <View style={s.filaTotal}>
          <Text style={s.suave}>IVA {fmtNum(totales.iva_pct)} %</Text>
          <Text>{formatEuros(totales.iva_cent)}</Text>
        </View>
        {totales.retencion_pct > 0 && (
          <View style={s.filaTotal}>
            <Text style={s.suave}>Retención IRPF {fmtNum(totales.retencion_pct)} %</Text>
            <Text>{"-" + formatEuros(totales.retencion_cent)}</Text>
          </View>
        )}
        <View style={s.filaTotalFinal}>
          <Text>{mensual ? "Total al mes" : "Total"}</Text>
          <Text>{formatEuros(totales.total_cent)}</Text>
        </View>
      </View>
    </View>
  );
}

export function PresupuestoPdf({ presupuesto: p, lineas, cliente, emisor }: DatosPdf) {
  const t = totalesPresupuesto(lineas, p.retencion_pct, p.iva_pct);
  const contactoEmisor = [emisor.email, formatTelefono(emisor.telefono)].filter(Boolean).join("  ·  ");
  const contactoCliente = [cliente.persona_contacto, cliente.email, formatTelefono(cliente.telefono), cliente.zona].filter(Boolean);

  return (
    <Document title={`Presupuesto ${p.numero}`} author={emisor.nombre ?? undefined} creator="Mi Gestión" producer="Mi Gestión">
      <Page size="A4" style={s.pagina}>
        <View style={s.cabecera}>
          <View style={{ maxWidth: 280 }}>
            {emisor.logo && <Image src={emisor.logo} style={s.logo} />}
            {emisor.nombre && <Text style={s.emisorNombre}>{emisor.nombre}</Text>}
            {emisor.nif && <Text>NIF {emisor.nif}</Text>}
            {emisor.direccion && <Text style={s.suave}>{emisor.direccion}</Text>}
            {contactoEmisor && <Text style={s.suave}>{contactoEmisor}</Text>}
          </View>
          <View>
            <Text style={s.titulo}>PRESUPUESTO</Text>
            <View style={[s.meta, { marginTop: 8 }]}>
              <Text style={s.metaEtiqueta}>Número</Text>
              <Text style={s.metaValor}>{p.numero}</Text>
            </View>
            <View style={s.meta}>
              <Text style={s.metaEtiqueta}>Fecha</Text>
              <Text style={s.metaValor}>{formatFecha(p.fecha)}</Text>
            </View>
            <View style={s.meta}>
              <Text style={s.metaEtiqueta}>Válido hasta</Text>
              <Text style={s.metaValor}>{formatFecha(validoHasta(p))}</Text>
            </View>
          </View>
        </View>

        <View style={s.cliente}>
          <Text style={s.etiquetaSeccion}>Para</Text>
          <Text style={s.clienteNombre}>{cliente.nombre_negocio}</Text>
          {contactoCliente.length > 0 && <Text style={s.suave}>{contactoCliente.join("  ·  ")}</Text>}
        </View>

        {t.hayUnico && (
          <TablaGrupo titulo="Pago único" lineas={lineas.filter((l) => l.tipo === "unico")} totales={t.unico} mensual={false} />
        )}
        {t.hayMensual && (
          <TablaGrupo titulo="Cuota mensual" lineas={lineas.filter((l) => l.tipo === "mensual")} totales={t.mensual} mensual />
        )}

        {p.notas && (
          <View style={s.texto} wrap={false}>
            <Text style={s.etiquetaSeccion}>Notas</Text>
            <Text>{p.notas}</Text>
          </View>
        )}
        {(p.condiciones || emisor.iban) && (
          <View style={s.texto} wrap={false}>
            <Text style={s.etiquetaSeccion}>{p.condiciones ? "Condiciones" : "Forma de pago"}</Text>
            {p.condiciones && <Text>{p.condiciones}</Text>}
            {emisor.iban && <Text>Pago por transferencia bancaria a {formatIban(emisor.iban)}</Text>}
          </View>
        )}

        <View style={s.pieLinea} fixed />
        {emisor.texto_pie_presupuesto && (
          <Text style={s.pieTexto} fixed>
            {emisor.texto_pie_presupuesto}
          </Text>
        )}
        <Text style={s.pieNumero} fixed>
          {p.numero}
        </Text>
      </Page>
    </Document>
  );
}
