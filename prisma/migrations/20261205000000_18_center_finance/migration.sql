-- 18 : finances diverses du centre (calcul du bénéfice net).
-- `center_expenses` : dépenses opérationnelles (réparations, fournitures, etc.).
-- `center_revenues` : revenus directs saisis manuellement par l'admin
--   (ex. contribution fixe d'un professeur qui n'utilise pas l'application),
--   avec lien optionnel vers le professeur concerné.
-- Ces deux tables sont nouvelles et isolées : aucune donnée existante n'est
-- modifiée ni supprimée.

CREATE TABLE "center_expenses" (
    "id" UUID NOT NULL,
    "center_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "category" VARCHAR(100),
    "date" DATE NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "center_expenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "center_revenues" (
    "id" UUID NOT NULL,
    "center_id" UUID NOT NULL,
    "teacher_id" UUID,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "category" VARCHAR(100),
    "date" DATE NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "center_revenues_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "center_expenses_center_id_date_idx" ON "center_expenses"("center_id", "date");
CREATE INDEX "center_revenues_center_id_date_idx" ON "center_revenues"("center_id", "date");
CREATE INDEX "center_revenues_center_id_teacher_id_idx" ON "center_revenues"("center_id", "teacher_id");

ALTER TABLE "center_expenses" ADD CONSTRAINT "center_expenses_center_id_fkey"
    FOREIGN KEY ("center_id") REFERENCES "centers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "center_revenues" ADD CONSTRAINT "center_revenues_center_id_fkey"
    FOREIGN KEY ("center_id") REFERENCES "centers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "center_revenues" ADD CONSTRAINT "center_revenues_teacher_id_fkey"
    FOREIGN KEY ("teacher_id") REFERENCES "utilisateurs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
