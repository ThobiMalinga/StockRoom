/*
  Warnings:

  - You are about to drop the `Company` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ItemVariant` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Location` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Site` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `StaffRole` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "ItemVariant" DROP CONSTRAINT "ItemVariant_companyId_fkey";

-- DropForeignKey
ALTER TABLE "Location" DROP CONSTRAINT "Location_siteId_fkey";

-- DropForeignKey
ALTER TABLE "Site" DROP CONSTRAINT "Site_companyId_fkey";

-- DropForeignKey
ALTER TABLE "StaffRole" DROP CONSTRAINT "StaffRole_companyId_fkey";

-- DropTable
DROP TABLE "Company";

-- DropTable
DROP TABLE "ItemVariant";

-- DropTable
DROP TABLE "Location";

-- DropTable
DROP TABLE "Site";

-- DropTable
DROP TABLE "StaffRole";
