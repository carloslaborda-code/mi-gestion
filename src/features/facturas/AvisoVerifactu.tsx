import { TriangleAlert } from "lucide-react";

/** Aviso obligatorio en la sección de facturas (registro interno, no facturación legal). */
export function AvisoVerifactu() {
  return (
    <div
      role="note"
      className="mb-6 flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
    >
      <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="space-y-1">
        <p className="font-semibold">Registro interno, no es un programa de facturación</p>
        <p>
          Las facturas de esta app sirven solo para controlar lo que facturas y cobras. La factura legal
          debe emitirse con un programa homologado (o como indique la empresa con la que te das de alta).
          Emitir facturas legales desde aquí exigiría cumplir el Reglamento de sistemas de facturación
          (RRSIF / Verifactu).
        </p>
      </div>
    </div>
  );
}
