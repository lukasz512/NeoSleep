/**
 * Content for the /julio proposal page (campaign page, same precedent as
 * eventoSpeakers.json). Two languages from one source; the view toggles.
 */
export type JulioLang = "es" | "en";

export interface JulioItem {
  name: string;
  text: string;
  evidence?: string;
  image?: string | null;
}
export interface JulioModule extends JulioItem {
  status: "live" | "build" | "plan";
  image?: string | null;
  bullets?: string[];
}
export interface JulioPhase {
  when: string;
  title: string;
  items: string[];
  later: boolean;
}
export interface JulioStep {
  label: string;
  status: string;
}

export interface JulioContent {
  doc: string;
  h1: string;
  lead: string;
  meta: string[];
  order: { title: string; subtitle: string; steps: JulioStep[] };
  roadmap: { title: string; lead: string; phases: JulioPhase[] };
  modules: {
    title: string;
    lead: string;
    status: Record<"live" | "build" | "plan", string>;
    controls: { all: string; prev: string; next: string };
    list: JulioModule[];
  };
  security: { title: string; lead: string; items: JulioItem[] };
  tenancy: { title: string; lead: string; items: JulioItem[] };
  compliance: {
    title: string;
    lead: string;
    nowLabel: string;
    nextLabel: string;
    now: string[];
    next: string[];
    dpa: string;
  };
  billing: { title: string; lead: string; items: JulioItem[] };
  next: { title: string; lead: string; items: JulioItem[] };
  foot: string;
}

export const julioContent: Record<JulioLang, JulioContent> = {
  "es": {
    "doc": "Propuesta de servicios · Borrador para conversación",
    "h1": "Del pedido al paciente, en una sola plataforma",
    "lead": "NeoSleep ya gestiona pacientes, citas, estudios, planes de tratamiento y pedidos de dispositivos con OrthoApnea. Proponemos empezar por una app para el paciente y crecer, módulo a módulo, y después sumar el lado del médico, para que OrthoApnea gestione sus propios recursos aquí.",
    "meta": [
      "Preparado para Julio, CEO de OrthoApnea",
      "Diciembre 2026",
      "Documento privado"
    ],
    "order": {
      "title": "Mi pedido",
      "subtitle": "Pedido de dispositivo",
      "steps": [
        {
          "label": "Pedido recibido",
          "status": "Hecho"
        },
        {
          "label": "En preparación",
          "status": "Hecho"
        },
        {
          "label": "Enviado",
          "status": "En curso"
        },
        {
          "label": "Entregado",
          "status": "Pendiente"
        }
      ]
    },
    "roadmap": {
      "title": "Hoja de ruta",
      "lead": "Una primera entrega acotada, con fecha. Lo que siga se acuerda juntos, con OrthoApnea.",
      "phases": [
        {
          "when": "T1 2027 · orientativo",
          "title": "App del paciente",
          "items": [
            "El paciente ve el estado de su pedido",
            "Versión básica, sobre la integración con OrthoApnea que ya funciona",
            "Acceso seguro con enlace personal"
          ],
          "later": false
        },
        {
          "when": "",
          "title": "El lado del médico",
          "items": [
            "Panel del médico con el estado de sus pacientes y pedidos",
            "Seguimiento de estudios y planes de tratamiento",
            "Se define con vuestro equipo, paso a paso"
          ],
          "later": true
        },
        {
          "when": "",
          "title": "Recursos de OrthoApnea en el CRM",
          "items": [
            "Stock, solicitudes y recursos propios",
            "Informes y KPI de operación",
            "Usuarios y roles de vuestro equipo"
          ],
          "later": true
        }
      ]
    },
    "modules": {
      "title": "Módulos que ya funcionan, y los que vienen",
      "lead": "Cada módulo lleva su estado. Nada planificado se presenta como terminado.",
      "controls": { "all": "Todos", "prev": "Anterior", "next": "Siguiente" },
      "status": {
        "live": "Operativo",
        "build": "En construcción",
        "plan": "Planificado"
      },
      "list": [
        {
          "status": "live",
          "name": "Recursos y stock de OrthoApnea",
          "text": "Inventario y solicitudes propias.",
          "image": "m-stock.svg",
          "bullets": ["Inventario de muestras","Solicitudes propias","Movimientos de stock"],
          "evidence": "apps/api/migrations/001_tenant_schema.sql"
        },
        {
          "status": "live",
          "name": "Portal del médico",
          "text": "Vista del médico sobre sus pacientes, estudios y pedidos.",
          "image": "m-portal.svg",
          "bullets": ["Sus pacientes y pedidos","Estudios y planes","Acceso con rol de médico"],
          "evidence": "apps/api/src/routes/doctorPanel.ts"
        },
        {
          "status": "live",
          "name": "Pacientes y ficha clínica",
          "text": "Alta, historial, cuestionarios y documentos del paciente.",
          "image": "m-patients",
          "bullets": ["Alta y ficha del paciente","Historial y cuestionarios","Acceso según rol y región"],
          "evidence": "apps/pwa/src/views/PatientDetailView.vue"
        },
        {
          "status": "live",
          "name": "Citas y calendario",
          "text": "Agenda, recordatorios y consentimiento por cita.",
          "image": "m-calendar",
          "bullets": ["Vistas de día, semana y mes","Recordatorios","Consentimiento por cita"],
          "evidence": "apps/api/src/routes/appointment.ts"
        },
        {
          "status": "live",
          "name": "Estudios de sueño y planes de tratamiento",
          "text": "Seguimiento del recorrido terapéutico.",
          "image": "m-treatments",
          "bullets": ["Estudios de sueño","Planes de tratamiento","Estado del recorrido"],
          "evidence": "apps/api/src/routes/treatmentPlan.ts"
        },
        {
          "status": "live",
          "name": "Pedidos de dispositivo con OrthoApnea",
          "text": "Un pedido por plan, conciliación diaria y sincronización de estado cuatro veces al día.",
          "image": "shot-order",
          "bullets": ["Un pedido por plan","Conciliación diaria","Estado sincronizado cuatro veces al día"],
          "evidence": "docs/ADR-028-device-order-provider-adapter.md"
        },
        {
          "status": "live",
          "name": "Documentos y firma",
          "text": "Plantillas, contenido editable y firma en el teléfono.",
          "image": "m-documents",
          "bullets": ["Plantillas editables","Firma en el teléfono","Documento guardado en la ficha"],
          "evidence": "apps/api/src/routes/signatureHandoff.ts"
        },
        {
          "status": "live",
          "name": "Panel del médico y directorio",
          "text": "Médicos, centros, territorios y vinculación con pacientes.",
          "image": "m-doctors",
          "bullets": ["Médicos y centros","Territorios","Vinculación con pacientes"],
          "evidence": "apps/api/src/routes/doctorPanel.ts"
        },
        {
          "status": "live",
          "name": "Notificaciones y avisos push",
          "text": "Preferencias por usuario y entrega en la app.",
          "image": "m-notifications",
          "bullets": ["Preferencias por usuario","Avisos en la app","Notificaciones push"],
          "evidence": "apps/api/src/routes/notification.ts"
        },
        {
          "status": "live",
          "name": "Formación y recursos",
          "text": "Biblioteca de documentos y guías para el equipo.",
          "image": "m-resources",
          "bullets": ["Documentos en PDF","Guías para el equipo","Siempre a mano en la app"],
          "evidence": "apps/api/src/routes/resourceDocuments.ts"
        },
        {
          "status": "build",
          "name": "App del paciente",
          "text": "Estado del pedido para el paciente. Fase 1.",
          "image": "bp-app.svg",
          "bullets": ["Estado del pedido en el móvil","Acceso seguro con enlace personal","Citas y documentos del paciente"],
          "evidence": "NEO-267"
        },
        {
          "status": "plan",
          "name": "Cola de escritura sin conexión",
          "text": "Trabajo offline para datos no clínicos. Hoy solo hay caché de lectura; requiere ADR propio.",
          "image": "m-offline.svg",
          "bullets": ["Solo datos no clínicos","Hoy: caché de lectura","Requiere decisión de arquitectura propia"],
          "evidence": "docs/ADR-013-offline-read-cache.md"
        },
        {
          "status": "plan",
          "name": "Certificados para pacientes y médicos",
          "text": "Certificados descargables de tratamiento y de cumplimiento. Aún sin diseño cerrado.",
          "image": "m-certificates.svg",
          "bullets": ["Certificado de tratamiento","Descarga desde la ficha","Se define con OrthoApnea"],
          "evidence": "docs/CERTIFICATIONS.md"
        },
        {
          "status": "plan",
          "name": "ISO 27001 e ISO 27701",
          "text": "Objetivo para 2027. Hoy no existe ninguna certificación.",
          "image": "m-iso.svg",
          "bullets": ["Meta 2027, sin fecha de auditoría","Hoy: controles documentados","Sin certificación vigente"],
          "evidence": "docs/CERTIFICATIONS.md"
        }
      ]
    
    },
    "security": {
      "title": "Seguridad: controles que existen hoy",
      "lead": "Cada control puede comprobarse en una revisión técnica con vuestro equipo.",
      "items": [
        {
          "name": "Sesiones de vida corta",
          "image": "sec-sessions.svg",
          "text": "Token de acceso de 15 minutos, token de renovación rotatorio con detección de reutilización, sin cookies.",
          "evidence": "docs/ADR-020-auth-token-rotation-no-cookies.md"
        },
        {
          "name": "Acceso con Google o contraseña",
          "image": "sec-access.svg",
          "text": "Roles por región: administrador, responsable, KAM, MSL, representante y médico.",
          "evidence": "apps/api/src/auth.ts"
        },
        {
          "name": "Registro de auditoría inmutable",
          "image": "sec-audit.svg",
          "text": "Quién hizo qué y cuándo, incluidas las acciones sobre pedidos del socio.",
          "evidence": "docs/ADR-010"
        },
        {
          "name": "Copia de seguridad nocturna cifrada",
          "image": "sec-backup.svg",
          "text": "Con comprobación de restauración.",
          "evidence": ".github/workflows/nightly-backup.yml"
        },
        {
          "name": "Análisis de seguridad automático",
          "image": "sec-scan.svg",
          "text": "Detección de secretos (gitleaks) y análisis de código (CodeQL) en cada cambio.",
          "evidence": ".github/workflows/security.yml"
        },
        {
          "name": "Vigilancia continua",
          "image": "sec-watch.svg",
          "text": "Prueba tras cada despliegue, conciliación diaria de pedidos y sincronización de estado.",
          "evidence": ".github/workflows/post-deploy-smoke.yml"
        }
      ]
    },
    "tenancy": {
      "title": "Multi-tenant y protección de datos",
      "lead": "Cada empresa vive en su propio esquema de base de datos. Es una propiedad del diseño, no una opción de configuración.",
      "items": [
        {
          "name": "Un esquema por cliente",
          "image": "ten-schema.svg",
          "text": "Los datos de OrthoApnea no comparten tablas con los de ningún otro cliente. El país es un atributo del usuario, no un cliente aparte.",
          "evidence": "apps/api/migrations/001_tenant_schema.sql"
        },
        {
          "name": "Datos clínicos solo con conexión",
          "image": "ten-offline.svg",
          "text": "Los datos del paciente no se guardan en el dispositivo (RGPD, art. 9). Se borra la caché al cerrar sesión.",
          "evidence": "docs/ADR-013-offline-read-cache.md"
        },
        {
          "name": "Diseño alineado con RGPD, LFPDPPP y EFPIA",
          "image": "ten-compliance.svg",
          "text": "Modelo de datos con forma FHIR, consentimientos y divulgaciones propias.",
          "evidence": "docs/CERTIFICATIONS.md"
        },
        {
          "name": "Cadena de proveedores bajo control",
          "image": "ten-suppliers.svg",
          "text": "Un adaptador por socio, con un único pedido por plan y reconciliación.",
          "evidence": "docs/ADR-017 · ADR-028"
        }
      ]
    },
    "compliance": {
      "title": "Cumplimiento: lo que hay, lo que viene",
      "lead": "Hoy no tenemos certificaciones. Lo decimos claro y mostramos el camino.",
      "nowLabel": "Hoy",
      "nextLabel": "Camino",
      "now": [
        "Sin certificaciones vigentes",
        "Controles de seguridad documentados (arriba)",
        "Región de alojamiento de datos: a confirmar por escrito antes de firmar"
      ],
      "next": [
        "Objetivo: ISO 27001 e ISO 27701 en 2027",
        "Contrato de encargado del tratamiento (DPA)",
        "Registro de subencargados",
        "Plan de auditoría anual y pruebas de intrusión"
      ],
      "dpa": "El contrato de encargado del tratamiento y el registro de subencargados se redactan con vuestro equipo legal. Este documento es el esquema, no el texto contractual."
    },
    "billing": {
      "title": "Modelo de contratación",
      "lead": "Presentamos la estructura. Las cifras se tratan en la reunión.",
      "items": [
        {
          "name": "Alta (setup)",
          "text": "Configuración del entorno de OrthoApnea, usuarios, roles y datos iniciales."
        },
        {
          "name": "Suscripción",
          "text": "Uso de la plataforma, alojamiento, mantenimiento y soporte."
        },
        {
          "name": "Módulos",
          "text": "Módulos adicionales según las fases que se activen."
        }
      ]
    },
    "next": {
      "title": "Siguientes pasos",
      "lead": "Cuatro pasos para pasar de este borrador a un acuerdo firmado, en el orden en que los daríamos.",
      "items": [
        { "name": "Revisar este borrador", "text": "Lo repasamos juntos y recogemos vuestros comentarios sobre alcance, módulos y lenguaje.", "image": "next-review.svg" },
        { "name": "Acordar el alcance de la Fase 1", "text": "Fijamos qué entra en la primera entrega y qué queda para después, con criterios de aceptación claros.", "image": "next-scope.svg" },
        { "name": "Confirmar región de datos y DPA", "text": "Elegimos dónde viven los datos y cerramos el esquema del acuerdo de tratamiento de datos.", "image": "next-dpa.svg" },
        { "name": "Acordar módulos y fechas", "text": "Decidimos qué módulos siguen a la Fase 1 y en qué orden, con fechas objetivo compartidas.", "image": "next-roadmap.svg" }
      ]
    },
    "foot": "NeoSleep. Documento orientativo, sin valor contractual. Fechas y alcance sujetos a acuerdo."
  },
  "en": {
    "doc": "Services proposal · Draft for discussion",
    "h1": "From the order to the patient, on one platform",
    "lead": "NeoSleep already handles patients, appointments, studies, treatment plans and device orders with OrthoApnea. We propose starting with a patient app and growing module by module, then add the doctor side, so OrthoApnea manages its own resources here.",
    "meta": [
      "Prepared for Julio, CEO of OrthoApnea",
      "December 2026",
      "Private document"
    ],
    "order": {
      "title": "My order",
      "subtitle": "Device order",
      "steps": [
        {
          "label": "Order received",
          "status": "Done"
        },
        {
          "label": "Being prepared",
          "status": "Done"
        },
        {
          "label": "Shipped",
          "status": "In progress"
        },
        {
          "label": "Delivered",
          "status": "Pending"
        }
      ]
    },
    "roadmap": {
      "title": "Roadmap",
      "lead": "A narrow, dated first delivery. Whatever follows is agreed together with OrthoApnea.",
      "phases": [
        {
          "when": "Q1 2027 · indicative",
          "title": "Patient app",
          "items": [
            "Patients see the status of their order",
            "Basic version, built on the OrthoApnea integration that already works",
            "Secure access with a personal link"
          ],
          "later": false
        },
        {
          "when": "",
          "title": "The doctor side",
          "items": [
            "Doctor panel with the status of their patients and orders",
            "Follow-up of studies and treatment plans",
            "Defined with your team, step by step"
          ],
          "later": true
        },
        {
          "when": "",
          "title": "OrthoApnea resources in the CRM",
          "items": [
            "Stock, requests and own resources",
            "Operations reports and KPIs",
            "Users and roles for your team"
          ],
          "later": true
        }
      ]
    },
    "modules": {
      "title": "Modules that work today, and those coming",
      "lead": "Every module carries its status. Nothing planned is shown as finished.",
      "controls": { "all": "All", "prev": "Previous", "next": "Next" },
      "status": {
        "live": "Live",
        "build": "In development",
        "plan": "Planned"
      },
      "list": [
        {
          "status": "live",
          "name": "OrthoApnea resources and stock",
          "text": "Own inventory and requests.",
          "image": "m-stock.svg",
          "bullets": ["Sample inventory","Own requests","Stock movements"],
          "evidence": "apps/api/migrations/001_tenant_schema.sql"
        },
        {
          "status": "live",
          "name": "Doctor portal",
          "text": "The doctor's view of their patients, studies and orders.",
          "image": "m-portal.svg",
          "bullets": ["Their patients and orders","Studies and plans","Doctor-role access"],
          "evidence": "apps/api/src/routes/doctorPanel.ts"
        },
        {
          "status": "live",
          "name": "Patients and clinical record",
          "text": "Registration, history, questionnaires and patient documents.",
          "image": "m-patients",
          "bullets": ["Patient registration and record","History and questionnaires","Access by role and region"],
          "evidence": "apps/pwa/src/views/PatientDetailView.vue"
        },
        {
          "status": "live",
          "name": "Appointments and calendar",
          "text": "Scheduling, reminders and consent per appointment.",
          "image": "m-calendar",
          "bullets": ["Day, week and month views","Reminders","Consent per appointment"],
          "evidence": "apps/api/src/routes/appointment.ts"
        },
        {
          "status": "live",
          "name": "Sleep studies and treatment plans",
          "text": "Follow-up of the therapy journey.",
          "image": "m-treatments",
          "bullets": ["Sleep studies","Treatment plans","Journey status"],
          "evidence": "apps/api/src/routes/treatmentPlan.ts"
        },
        {
          "status": "live",
          "name": "Device orders with OrthoApnea",
          "text": "One order per plan, daily reconciliation and status sync four times a day.",
          "image": "shot-order",
          "bullets": ["One order per plan","Daily reconciliation","Status synced four times a day"],
          "evidence": "docs/ADR-028-device-order-provider-adapter.md"
        },
        {
          "status": "live",
          "name": "Documents and signature",
          "text": "Templates, editable content and signing on the phone.",
          "image": "m-documents",
          "bullets": ["Editable templates","Signing on the phone","Document saved in the record"],
          "evidence": "apps/api/src/routes/signatureHandoff.ts"
        },
        {
          "status": "live",
          "name": "Doctor panel and directory",
          "text": "Doctors, centres, territories and patient links.",
          "image": "m-doctors",
          "bullets": ["Doctors and centres","Territories","Patient links"],
          "evidence": "apps/api/src/routes/doctorPanel.ts"
        },
        {
          "status": "live",
          "name": "Notifications and push alerts",
          "text": "Per-user preferences and in-app delivery.",
          "image": "m-notifications",
          "bullets": ["Per-user preferences","In-app alerts","Push notifications"],
          "evidence": "apps/api/src/routes/notification.ts"
        },
        {
          "status": "live",
          "name": "Training and resources",
          "text": "A library of documents and guides for the team.",
          "image": "m-resources",
          "bullets": ["PDF documents","Team guides","Always at hand in the app"],
          "evidence": "apps/api/src/routes/resourceDocuments.ts"
        },
        {
          "status": "build",
          "name": "Patient app",
          "text": "Order status for the patient. Phase 1.",
          "image": "bp-app.svg",
          "bullets": ["Order status on the phone","Secure access with a personal link","Appointments and documents"],
          "evidence": "NEO-267"
        },
        {
          "status": "plan",
          "name": "Offline write queue",
          "text": "Offline work for non-clinical data. Only a read cache exists today; needs its own ADR.",
          "image": "m-offline.svg",
          "bullets": ["Non-clinical data only","Read cache exists today","Needs its own ADR first"],
          "evidence": "docs/ADR-013-offline-read-cache.md"
        },
        {
          "status": "plan",
          "name": "Certificates for patients and doctors",
          "text": "Signed certificates issued from the record. Not built yet.",
          "image": "m-certificates.svg",
          "bullets": ["Issued from the clinical record","For patients and for doctors","Not built yet"],
          "evidence": "docs/CERTIFICATIONS.md"
        },
        {
          "status": "plan",
          "name": "ISO 27001 and ISO 27701",
          "text": "A goal for 2027. No certification exists today.",
          "image": "m-iso.svg",
          "bullets": ["Goal for 2027","No certification today","Controls reviewed with your team"],
          "evidence": "docs/CERTIFICATIONS.md"
        }
      ]
    
    },
    "security": {
      "title": "Security: controls that exist today",
      "lead": "Each control can be checked in a technical review with your team.",
      "items": [
        {
          "name": "Short-lived sessions",
          "image": "sec-sessions.svg",
          "text": "15-minute access token, rotating refresh token with reuse detection, no cookies.",
          "evidence": "docs/ADR-020-auth-token-rotation-no-cookies.md"
        },
        {
          "name": "Google or password sign-in",
          "image": "sec-access.svg",
          "text": "Region-scoped roles: admin, manager, KAM, MSL, rep and doctor.",
          "evidence": "apps/api/src/auth.ts"
        },
        {
          "name": "Immutable audit log",
          "image": "sec-audit.svg",
          "text": "Who did what and when, including actions on partner orders.",
          "evidence": "docs/ADR-010"
        },
        {
          "name": "Encrypted nightly backup",
          "image": "sec-backup.svg",
          "text": "With a restore check.",
          "evidence": ".github/workflows/nightly-backup.yml"
        },
        {
          "name": "Automated security scanning",
          "image": "sec-scan.svg",
          "text": "Secret detection (gitleaks) and code analysis (CodeQL) on every change.",
          "evidence": ".github/workflows/security.yml"
        },
        {
          "name": "Continuous monitoring",
          "image": "sec-watch.svg",
          "text": "Smoke test after every deploy, daily order reconciliation and status sync.",
          "evidence": ".github/workflows/post-deploy-smoke.yml"
        }
      ]
    },
    "tenancy": {
      "title": "Multi-tenant and data protection",
      "lead": "Each company lives in its own database schema. This is a design property, not a configuration option.",
      "items": [
        {
          "name": "One schema per client",
          "image": "ten-schema.svg",
          "text": "OrthoApnea data shares no tables with any other client. Country is a user attribute, not a separate client.",
          "evidence": "apps/api/migrations/001_tenant_schema.sql"
        },
        {
          "name": "Clinical data only online",
          "image": "ten-offline.svg",
          "text": "Patient data is not stored on the device (GDPR Art. 9). The cache is cleared on sign-out.",
          "evidence": "docs/ADR-013-offline-read-cache.md"
        },
        {
          "name": "Design aligned with GDPR, LFPDPPP and EFPIA",
          "image": "ten-compliance.svg",
          "text": "FHIR-shaped data model, consents and own disclosure records.",
          "evidence": "docs/CERTIFICATIONS.md"
        },
        {
          "name": "Supplier chain under control",
          "image": "ten-suppliers.svg",
          "text": "One adapter per partner, a single order per plan, and reconciliation.",
          "evidence": "docs/ADR-017 · ADR-028"
        }
      ]
    },
    "compliance": {
      "title": "Compliance: what exists, what comes",
      "lead": "Today we hold no certifications. We say so plainly and show the path.",
      "nowLabel": "Today",
      "nextLabel": "The path",
      "now": [
        "No current certifications",
        "Documented security controls (above)",
        "Data hosting region: to be confirmed in writing before signing"
      ],
      "next": [
        "Target: ISO 27001 and ISO 27701 in 2027",
        "Data processing agreement (DPA)",
        "Sub-processor register",
        "Annual audit plan and penetration tests"
      ],
      "dpa": "The processing agreement and sub-processor register are drafted with your legal team. This document is the outline, not contract text."
    },
    "billing": {
      "title": "Commercial model",
      "lead": "We present the structure. Figures are discussed in the meeting.",
      "items": [
        {
          "name": "Setup",
          "text": "Configuration of the OrthoApnea environment, users, roles and initial data."
        },
        {
          "name": "Subscription",
          "text": "Platform use, hosting, maintenance and support."
        },
        {
          "name": "Modules",
          "text": "Additional modules according to the phases switched on."
        }
      ]
    },
    "next": {
      "title": "Next steps",
      "lead": "Four steps from this draft to a signed agreement, in the order we would take them.",
      "items": [
        { "name": "Review this draft", "text": "We go through it together and collect your comments on scope, modules and wording.", "image": "next-review.svg" },
        { "name": "Agree the scope of Phase 1", "text": "We fix what goes into the first delivery and what waits, with clear acceptance criteria.", "image": "next-scope.svg" },
        { "name": "Confirm data region and DPA", "text": "We choose where the data lives and close the outline of the data processing agreement.", "image": "next-dpa.svg" },
        { "name": "Agree modules and dates", "text": "We decide which modules follow Phase 1 and in what order, with shared target dates.", "image": "next-roadmap.svg" }
      ]
    },
    "foot": "NeoSleep. Indicative document, not contractual. Dates and scope subject to agreement."
  }
};
