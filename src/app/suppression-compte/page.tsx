import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck, Smartphone, Trash2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Supprimer votre compte — Étudnet",
  description:
    "Comment supprimer définitivement votre compte Étudnet et les données personnelles associées, depuis l'application ou par e-mail.",
};

const CONTACT_EMAIL = "contact@etudnet.app";
const LAST_UPDATE = "11 décembre 2026";

function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
        {title}
      </h2>
      <div className="mt-2 space-y-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
        {children}
      </div>
    </section>
  );
}

export default function SuppressionComptePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white px-4 py-10 dark:from-[#12141a] dark:to-[#0f1116]">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour à la connexion
        </Link>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9 dark:border-[#2a2d35] dark:bg-[#181b22]">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
              <Trash2 className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Supprimer votre compte
              </h1>
              <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-500">
                Application Étudnet — dernière mise à jour : {LAST_UPDATE}
              </p>
            </div>
          </div>

          <p className="mt-5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-400">
            Vous pouvez supprimer définitivement votre compte Étudnet et les
            données personnelles qui y sont rattachées. La suppression est
            immédiate et irréversible : elle ne peut pas être annulée.
          </p>

          <Block title="Option 1 — Depuis l'application (comptes élève et professeur)">
            <p className="flex items-start gap-2">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Connectez-vous, ouvrez <strong>Profil</strong>, puis la section{" "}
                <strong>Zone dangereuse</strong> et appuyez sur{" "}
                <strong>Supprimer mon compte</strong>. Confirmez avec votre mot
                de passe. La suppression est appliquée immédiatement.
              </span>
            </p>
          </Block>

          <Block title="Option 2 — Par e-mail">
            <p className="flex items-start gap-2">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Si vous ne pouvez plus vous connecter, écrivez à{" "}
                <a
                  href={`mailto:${CONTACT_EMAIL}?subject=Suppression%20de%20compte`}
                  className="font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  {CONTACT_EMAIL}
                </a>{" "}
                depuis l&apos;adresse e-mail associée au compte, avec l&apos;objet
                « Suppression de compte ». Nous vérifions que la demande
                provient bien du titulaire du compte, puis nous procédons à la
                suppression dans un délai maximal de 30 jours.
              </span>
            </p>
          </Block>

          <Block title="Données supprimées">
            <ul className="mt-1 list-disc space-y-1.5 pl-5">
              <li>Nom, prénom, adresse e-mail, téléphone et photo de profil.</li>
              <li>Inscriptions aux groupes, présences, notes et documents personnels.</li>
              <li>Messages et notifications liés au compte.</li>
              <li>Jeton de notifications push et préférences associées.</li>
              <li>Identifiants de connexion et sessions actives.</li>
            </ul>
          </Block>

          <Block title="Données conservées">
            <p>
              Certaines pièces strictement nécessaires sont conservées pour
              respecter nos obligations légales, comptables et fiscales, ou pour
              nous défendre en cas de litige : reçus et écritures financières
              (montants, dates, références), pendant la durée légale de
              conservation applicable. Ces éléments ne sont plus associés à un
              compte actif et ne permettent pas de vous reconnecter.
            </p>
            <p>
              Les copies de sauvegarde techniques sont purgées automatiquement au
              plus tard 30 jours après la suppression.
            </p>
          </Block>

          <Block title="Comptes administrateurs et comptes du centre">
            <p>
              Les comptes administrateurs et les comptes créés par un centre
              éducatif relèvent de la responsabilité de ce centre : ils peuvent
              contenir des données pédagogiques et financières partagées. Pour
              leur suppression, la demande est traitée avec l&apos;administrateur
              du centre, qui peut nous la transmettre à l&apos;adresse{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </Block>

          <div className="mt-8 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-[12.5px] leading-relaxed text-slate-600 dark:border-[#2a2d35] dark:bg-[#12141a] dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
            <span>
              Pour en savoir plus sur les données traitées et vos droits,
              consultez la{" "}
              <Link
                href="/confidentialite"
                className="font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                politique de confidentialité
              </Link>
              .
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
