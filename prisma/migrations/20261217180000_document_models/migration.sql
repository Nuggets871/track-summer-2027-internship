-- AlterTable
ALTER TABLE "User" ADD COLUMN     "spontaneousMessageReference" TEXT,
ADD COLUMN     "cvTemplateDocumentId" TEXT;

-- AlterTable
ALTER TABLE "GeneratedCv" ADD COLUMN     "templateContent" TEXT,
ADD COLUMN     "templateDocumentId" TEXT;
