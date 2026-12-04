CREATE TABLE "telegram_admin_codigos" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"codigo" text NOT NULL,
	"expira_en" timestamp NOT NULL,
	"usado_en" timestamp,
	"usado_por" text,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_admin_codigos_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "telegram_admin_vinculos" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"chat_id" text NOT NULL,
	"nombre" text,
	"creado_en" timestamp DEFAULT now() NOT NULL,
	"ultimo_uso_en" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_admin_vinculos_chat_unique" UNIQUE("chat_id")
);
--> statement-breakpoint
ALTER TABLE "telegram_admin_codigos" ADD CONSTRAINT "telegram_admin_codigos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_admin_vinculos" ADD CONSTRAINT "telegram_admin_vinculos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "telegram_admin_codigos_user_idx" ON "telegram_admin_codigos" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "telegram_admin_vinculos_user_idx" ON "telegram_admin_vinculos" USING btree ("user_id");