import { Link } from "react-router-dom";
import Checkbox from "./ui/Checkbox";

export default function LegalConsent({ checked, onChange, error }) {
  return (
    <Checkbox checked={checked} onChange={onChange} error={error}>
      He leído y acepto los{" "}
      <Link
        to="/terminos-y-condiciones"
        onClick={(event) => event.stopPropagation()}
        className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-500"
      >
        Términos y Condiciones
      </Link>{" "}
      y confirmo haber leído el{" "}
      <Link
        to="/aviso-de-privacidad"
        onClick={(event) => event.stopPropagation()}
        className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-500"
      >
        Aviso de Privacidad de Match Room
      </Link>.
    </Checkbox>
  );
}
