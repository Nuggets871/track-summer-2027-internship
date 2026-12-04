-- Administrative flag.
--
-- There is no admin UI yet: the flag exists so an account can be marked as
-- administrator (the seed creates one) and read from the session. It is never
-- set from a request, only in the database or by the seed.

ALTER TABLE "User" ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false;
