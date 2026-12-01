import { ArrowLeft, LockKeyhole, Scale } from "lucide-react";
import { Link } from "react-router-dom";
import Backdrop from "../components/Backdrop";
import Logo from "../components/Logo";

const TODAY = "28 de noviembre de 2026";

function LegalLayout({ icon: Icon, eyebrow, title, children }) {
  return (
    <Backdrop>
      <main className="w-full max-w-4xl animate-fade-up rounded-3xl border border-white/70 bg-white/95 p-5 shadow-[0_30px_80px_-30px_rgba(91,33,182,0.45)] sm:p-8 lg:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line/70 pb-5">
          <Logo />
          <Link to="/login" className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50">
            <ArrowLeft size={16} aria-hidden="true" /> Volver
          </Link>
        </div>
        <div className="mt-8 flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700"><Icon size={21} aria-hidden="true" /></span>
          <div>
            <p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">{eyebrow}</p>
            <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{title}</h1>
            <p className="mt-2 text-sm text-muted">Versión informativa vigente desde el {TODAY}.</p>
          </div>
        </div>
        <div className="mt-8 space-y-7 text-sm leading-7 text-muted [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-ink [&_h2]:sm:text-2xl [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
          {children}
        </div>
        <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-line/70 pt-5 text-sm font-semibold text-brand-700">
          <Link to="/aviso-de-privacidad" className="hover:underline">Aviso de Privacidad</Link>
          <Link to="/terminos-y-condiciones" className="hover:underline">Términos y Condiciones</Link>
          <Link to="/login" className="hover:underline">Iniciar sesión</Link>
        </footer>
      </main>
    </Backdrop>
  );
}

export function PrivacyNotice() {
  return (
    <LegalLayout icon={LockKeyhole} eyebrow="Privacidad" title="Aviso de Privacidad — Match Room">
      <section><h2>Responsable y alcance actual</h2><p>Match Room es una aplicación en desarrollo. Esta versión no tiene configurados en la interfaz un responsable legal, domicilio ni canal de contacto de privacidad; por eso no se muestran datos de contacto inventados. Antes de publicar el servicio para uso general, debe incorporarse esa información y un mecanismo verificable para atender solicitudes.</p></section>
      <section><h2>Datos que se solicitan</h2><p>Para crear y usar una cuenta se pueden solicitar correo electrónico, nombre, apellidos, fecha de nacimiento, ocupación y presentación. Durante el onboarding también se solicitan ciudad, zonas preferidas, presupuesto, fecha estimada de mudanza y preferencias de convivencia, como horarios, limpieza, mascotas, fumar y visitas.</p><p>El acceso con Google utiliza el identificador, correo y nombre disponibles en el token de Google que el backend valida. Match Room no guarda la contraseña de Google ni conserva el ID token en el almacenamiento del navegador.</p></section>
      <section><h2>Finalidades</h2><ul><li>Crear y mantener la cuenta y su sesión.</li><li>Completar el perfil y mostrar coincidencias o espacios según las funcionalidades disponibles.</li><li>Aplicar las preferencias de visibilidad que el backend soporte.</li><li>Conservar catálogos públicos de ciudades y zonas para que la interfaz pueda funcionar sin conexión cuando ya fueron consultados.</li></ul></section>
      <section><h2>Almacenamiento y seguridad técnica</h2><p>Los datos de cuenta y perfil se consultan y almacenan en PostgreSQL mediante el backend. La sesión se mantiene con una cookie HttpOnly; el frontend no guarda tokens de sesión en localStorage. El navegador puede conservar los catálogos públicos de ciudades y zonas en IndexedDB, metadatos no sensibles del App Shell y borradores del onboarding en localStorage, además de los recursos estáticos de la aplicación en Cache Storage. Estos mecanismos no sustituyen la base de datos ni deben contener contraseñas.</p></section>
      <section><h2>Visibilidad y terceros</h2><p>El correo y la sesión no forman parte de los perfiles públicos. Los perfiles públicos son proyectados por el backend aplicando la configuración de privacidad disponible. Google interviene únicamente cuando eliges iniciar sesión con Google, bajo sus propios términos y aviso de privacidad.</p></section>
      <section><h2>Consentimiento, derechos y límites</h2><p>El registro solicita la aceptación de los Términos y la confirmación de lectura de este aviso antes de continuar. El backend conserva la aceptación de los documentos legales y la declaración de mayoría de edad asociadas a la cuenta.</p><p>La aplicación aún no expone un canal para solicitudes de acceso, rectificación, cancelación, oposición o eliminación. No envíes solicitudes sensibles por campos de perfil; este canal debe habilitarse antes de una publicación pública.</p></section>
      <section><h2>Cambios al aviso</h2><p>Si cambian los datos tratados, sus finalidades o los mecanismos de contacto, este aviso debe actualizarse y su versión debe ponerse a disposición antes de solicitar una nueva aceptación.</p></section>
    </LegalLayout>
  );
}

export function TermsAndConditions() {
  return (
    <LegalLayout icon={Scale} eyebrow="Uso de Match Room" title="Términos y Condiciones — Match Room">
      <section><h2>Propósito</h2><p>Match Room busca facilitar la búsqueda de vivienda compartida y la compatibilidad entre personas. Las funciones visibles dependen de la versión de la aplicación y de la disponibilidad del servicio.</p></section>
      <section><h2>Cuenta y datos veraces</h2><p>Debes proporcionar información veraz, mantener la confidencialidad de tus credenciales y usar una cuenta propia. Para registrarte debes declarar que tienes al menos 18 años. No se permite usar la aplicación para suplantar a otra persona, publicar información engañosa o eludir los controles de acceso.</p></section>
      <section><h2>Convivencia y publicaciones</h2><ul><li>Respeta a las demás personas y evita contenido discriminatorio, violento, fraudulento o ilícito.</li><li>Describe con claridad tus preferencias y, si publicas un espacio, verifica que la información sea cierta.</li><li>No compartas datos de contacto, documentos o información sensible de otras personas sin su autorización.</li></ul></section>
      <section><h2>Acuerdos de vivienda</h2><p>Match Room no es parte de contratos, pagos, depósitos ni acuerdos entre usuarios. Las personas usuarias deben verificar por su cuenta la información, la propiedad o disponibilidad del espacio y formalizar cualquier acuerdo de vivienda conforme a la legislación aplicable.</p></section>
      <section><h2>Disponibilidad y seguridad</h2><p>La aplicación puede estar en mantenimiento, requerir conexión para algunas funciones o presentar cambios mientras está en desarrollo. No se garantiza la disponibilidad continua ni la compatibilidad entre personas. Las decisiones de convivencia corresponden a quienes participan.</p></section>
      <section><h2>Reportes y contacto</h2><p>Esta versión no expone un canal de reportes ni atención legal configurado. Si el proyecto se publica, deberá añadir un canal verificable antes de afirmar que puede gestionar reportes o solicitudes.</p></section>
      <section><h2>Aceptación</h2><p>Al marcar la casilla de registro, confirmas que leíste este documento y el Aviso de Privacidad. La aplicación valida esa confirmación para continuar y el backend registra la aceptación asociada a la cuenta.</p></section>
    </LegalLayout>
  );
}
