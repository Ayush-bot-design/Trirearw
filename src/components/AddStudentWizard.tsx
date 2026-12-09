import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Checkbox } from "./ui/checkbox";
import {
  ChevronRight,
  ChevronLeft,
  Save,
  Upload,
  User,
  Users,
  GraduationCap,
  FileText,
  CheckCircle2,
  Loader2,
  IndianRupee,
  CalendarDays,
  Coins,
  Info,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { APPLE_SPRING_SNAPPY } from "../lib/motion";
import { useDropzone } from "react-dropzone";
import { api } from "../lib/api";
import { FeeEmiPreview } from "./FeeEmiPreview";
import { AnnualEmiPolicyMaker } from "./AnnualEmiPolicyMaker";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import { useAuth } from "../contexts/AuthContext";

interface LocalDateInputProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}

export function LocalDateInput({ value, onChange, className, placeholder = "DD/MM/YYYY" }: LocalDateInputProps) {
  // Convert YYYY-MM-DD to DD/MM/YYYY for the text display
  const toDisplayValue = (iso: string) => {
    if (!iso) return "";
    const parts = iso.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return iso;
  };

  const [text, setText] = React.useState(toDisplayValue(value));
  const hiddenInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setText(toDisplayValue(value));
  }, [value]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let input = e.target.value;
    
    // Allow only digits and slashes
    input = input.replace(/[^\d/]/g, "");

    // Automatically add slashes
    if (input.length === 2 && !input.endsWith("/")) {
      if (e.nativeEvent && (e.nativeEvent as any).inputType !== "deleteContentBackward") {
        input += "/";
      }
    } else if (input.length === 5 && input.lastIndexOf("/") === 2) {
      if (e.nativeEvent && (e.nativeEvent as any).inputType !== "deleteContentBackward") {
        input += "/";
      }
    }

    if (input.length > 10) {
      input = input.slice(0, 10);
    }

    setText(input);

    if (input.length === 10) {
      const parts = input.split("/");
      if (parts.length === 3) {
        const d = parts[0];
        const m = parts[1];
        const y = parts[2];
        if (d.length === 2 && m.length === 2 && y.length === 4) {
          onChange(`${y}-${m}-${d}`);
        }
      }
    } else if (input === "") {
      onChange("");
    }
  };

  const handleDateSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.value; // YYYY-MM-DD
    if (selected) {
      onChange(selected);
    }
  };

  return (
    <div className="relative flex items-center w-full">
      <Input
        type="text"
        value={text}
        onChange={handleTextChange}
        placeholder={placeholder}
        className={`${className} pr-10`}
      />
      <div 
        className="absolute right-3 cursor-pointer text-slate-400 hover:text-amber-600 transition-colors"
        onClick={() => {
          try {
            hiddenInputRef.current?.showPicker();
          } catch (err) {
            hiddenInputRef.current?.click();
          }
        }}
      >
        <CalendarDays className="h-5 w-5" />
      </div>
      <input
        type="date"
        ref={hiddenInputRef}
        value={value || ""}
        onChange={handleDateSelect}
        className="absolute w-0 h-0 opacity-0 pointer-events-none"
      />
    </div>
  );
}

const wizardSchema = z.object({
  firstName: z.string().min(2, "Required"),
  lastName: z.string().min(2, "Required"),
  dateOfBirth: z.string().optional(),
  enrollmentDate: z.string().min(1, "Admission Date is required"),
  gender: z.string().min(1, "Required"),
  nationality: z.string().default("Domestic"),
  isInternational: z.boolean().default(false),
  passportNumber: z.string().optional(),
  visaStatus: z.string().optional(),
  grade: z.string().optional().default(""),
  batchId: z.string().min(1, "Batch is required"),
  installmentsCount: z.string().optional(), // Make optional because we have custom fee structure now

  // Fee Structure
  downpaymentAmount: z.string().optional(),
  downpaymentDate: z.string().optional(),
  feePerInstallmentAmount: z.string().optional(), // Made optional to prevent dual-input unmount issues, validated manually
  monthlyFeeAmount: z.string().optional(),
  annualCourseFee: z.string().optional(),
  feeInstallmentGap: z.string().optional().default("1"),
  feeDuration: z.string().optional(),
  feeAsLongAsContinues: z.boolean().default(false),

  divideRemaining: z.boolean().default(false).optional(),
  targetEndMonth: z.string().optional(),
  emiFrequency: z.string().optional().default("Monthly"),
  customEmis: z
    .array(
      z.object({
        id: z.string(),
        date: z.string(),
        amount: z.number(),
        label: z.string(),
      }),
    )
    .optional(),

  annualEmiFrequency: z.string().optional().default("Monthly"),
  annualEmiCustomTerms: z.string().optional(),
  annualEmiCustomGap: z.string().optional(),
  annualEmis: z.array(z.any()).optional(),

  parent1Name: z.string().min(2, "Required"),
  parent1Relation: z.string().min(2, "Required"),
  parent1Occupation: z.string().optional(),
  parent1Whatsapp: z.string().optional().or(z.literal("")),
  parent1Contact: z.string().regex(/^\d{10}$/, "Must be 10 digits"),

  addressLine1: z.string().min(5, "Address is required"),
  city: z.string().min(2, "City is required"),
  state: z.string().min(2, "State is required"),
  zipCode: z.string().min(4, "Required"),

  previousSchool: z.string().optional(),
  lastGradeCompleted: z.string().optional(),
  reasonForLeaving: z.string().optional(),
  previousGpa: z.string().optional(),

  allergies: z.string().optional(),
  medicalConditions: z.string().optional(),
  dailyMedications: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactRelation: z.string().optional(),
  emergencyContactNumber: z.string().optional(),
});

type WizardFormValues = z.infer<typeof wizardSchema>;

const STEPS = [
  { id: 1, title: "Student details", icon: User },
  { id: 2, title: "Parent & Address", icon: Users },
  { id: 3, title: "Fee Structure", icon: GraduationCap },
];

interface DocumentDropzoneProps {
  docType: string;
  label: string;
  file?: File;
  onDropFile: (docType: string, file: File) => void;
}

const DocumentDropzone = ({
  docType,
  label,
  file,
  onDropFile,
}: DocumentDropzoneProps) => {
  // @ts-ignore
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      "application/pdf": [".pdf"],
      "image/*": [".jpeg", ".jpg", ".png"],
    },
    maxSize: 5242880, // 5MB
    onDrop: ((acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        onDropFile(docType, acceptedFiles[0]);
      }
    }) as any,
  });

  return (
    <div
      {...getRootProps()}
      className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-[border-color,background-color,box-shadow] ${
        file
          ? "border-blue-500/50 bg-blue-50/50 shadow-sm"
          : isDragActive
            ? "border-blue-500 bg-blue-50/80 shadow-sm"
            : "border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-blue-500/30"
      }`}
    >
      <input {...getInputProps()} />
      {file ? (
        <div className="flex flex-col items-center">
          <div className="h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center mb-3">
            <CheckCircle2 className="h-5 w-5 text-amber-600" />
          </div>
          <p
            className="text-[13px] font-bold text-blue-700 truncate max-w-[150px]"
            title={file.name}
          >
            {file.name}
          </p>
          <p className="text-[11px] font-bold tracking-wider text-amber-600/60 uppercase mt-1">
            Tap to Replace
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center text-slate-500">
          <div className="h-10 w-10 bg-white shadow-sm border border-slate-100 rounded-full flex items-center justify-center mb-3 text-slate-400">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-[13px] font-bold text-slate-700">{label}</p>
          <p className="text-[11px] font-bold tracking-wide uppercase text-slate-400 mt-1">
            Max 5MB (PDF, JPG)
          </p>
        </div>
      )}
    </div>
  );
};

export function AddStudentWizard({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const { profile } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [documents, setDocuments] = useState<Record<string, File>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [availableBatches, setAvailableBatches] = useState<any[]>([]);
  const [availableGrades, setAvailableGrades] = useState<any[]>([]);
  const [feeTab, setFeeTab] = useState<string>("monthly");

  React.useEffect(() => {
    if (open) {
      // Fire-and-forget background ping to wake up the Express backend from any cold start slumbers
      // Waking it up now means it will be hot and ready by the time the user hits "Submit"
      fetch("/api/health").catch(() => {});
    }
  }, [open]);

  React.useEffect(() => {
    (async () => {
      const data = await api.getBatches();
      if (data) setAvailableBatches(data);
      const gradesData = await api.getGrades();
      if (gradesData) setAvailableGrades(gradesData);
    })();
  }, []);

  const getTodayLocalYmd = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const {
    register,
    handleSubmit,
    control,
    watch,
    trigger,
    setError,
    formState: { errors },
    reset,
    setValue,
    getValues,
  } = useForm<WizardFormValues>({
    // @ts-ignore
    resolver: zodResolver(wizardSchema),
    mode: "onChange",
    defaultValues: {
      isInternational: false,
      enrollmentDate: getTodayLocalYmd(),
      targetEndMonth: "2027-02-28",
      divideRemaining: true,
    },
  });

  const isInternational = watch("isInternational");
  const dob = watch("dateOfBirth");
  const selectedBatchId = watch("batchId");
  const selectedBatch = availableBatches.find((b) => b.id === selectedBatchId);

  const monthlyFeeVal = watch("monthlyFeeAmount");
  const annualFeeVal = watch("annualCourseFee");

  React.useEffect(() => {
    const activeTab = feeTab || "monthly";
    const currentVal = activeTab === "annual" ? annualFeeVal : monthlyFeeVal;
    setValue("feePerInstallmentAmount", currentVal || "", { shouldValidate: true });
  }, [monthlyFeeVal, annualFeeVal, feeTab, setValue]);

  const [isAddingGrade, setIsAddingGrade] = useState(false);
  const [newGradeName, setNewGradeName] = useState("");
  const [isAddingGradeSubmitting, setIsAddingGradeSubmitting] = useState(false);

  const handleCreateGrade = async () => {
    if (!newGradeName.trim()) return;
    setIsAddingGradeSubmitting(true);
    const newGrade = { name: newGradeName };
    const res = await api.addGrade(newGrade);
    if (res.data && res.data.length > 0) {
      setAvailableGrades([...availableGrades, res.data[0]]);
      setValue("grade", res.data[0].name, { shouldValidate: true });
      setNewGradeName("");
      setIsAddingGrade(false);
    }
    setIsAddingGradeSubmitting(false);
  };

  const nextStep = async () => {
    let fieldsToValidate: (keyof WizardFormValues)[] = [];
    if (currentStep === 1) {
      fieldsToValidate = [
        "firstName",
        "lastName",
        "enrollmentDate",
        "gender",
        "grade",
        "batchId",
      ];
    } else if (currentStep === 2) {
      fieldsToValidate = [
        "parent1Name",
        "parent1Relation",
        "parent1Contact",
        "parent1Whatsapp",
        "parent1Occupation",
        "addressLine1",
        "city",
        "state",
        "zipCode",
      ];
    } else if (currentStep === 3) {
      fieldsToValidate = ["feePerInstallmentAmount"];
    }

    const isStepValid = await trigger(fieldsToValidate);

    if (currentStep === 3 && isStepValid) {
      const isDivide = feeTab === "monthly" || watch("divideRemaining");
      const targetMonthVal = watch("targetEndMonth");
      if (isDivide && !targetMonthVal) {
        setError("targetEndMonth", {
          message: "Please select a Target End Date for dividing the remaining fee.",
        });
        return;
      }
    }

    if (isStepValid) {
      setCurrentStep((s) => s + 1);
    }
  };

  const prevStep = () => setCurrentStep((s) => s - 1);

  const onSubmit = async (data: any) => {
    // Prevent implicit submission (like pressing Enter) before the final step
    if (currentStep !== 3) {
      if (currentStep < 3) {
        nextStep();
      }
      return;
    }

    if (!data.feePerInstallmentAmount || isNaN(parseFloat(data.feePerInstallmentAmount)) || parseFloat(data.feePerInstallmentAmount) <= 0) {
      setError("feePerInstallmentAmount", { message: `Please provide a valid ${feeTab === 'annual' ? "Total Course Fee" : "Monthly Fee Amount"}.` });
      return;
    }

    setIsSubmitting(true);
    try {
      const studentId = `${data.firstName.toLowerCase()}_${Date.now()}`;
      const docUrls: Record<string, string> = {};

      // 1. Upload documents concurrently
      await Promise.all(
        Object.entries(documents).map(async ([type, fileVal]) => {
          if (!fileVal) return;
          const file = fileVal as any;
          try {
            const path = `${studentId}/${type}_${file.name}`;
            const { url, error } = await api.uploadFile(path, file);

            if (error) {
              console.warn(
                `File upload skipped for ${type}: ${error.message}. Ensure 'student-documents' bucket exists in Supabase.`,
              );
              return;
            }
            if (url) docUrls[`${type}Url`] = url;
          } catch (fileErr) {
            console.warn(`Failed to upload ${type}:`, fileErr);
          }
        })
      );

      // 2. Prepare database payload (map camelCase to snake_case)
      const payload = {
        first_name: data.firstName,
        last_name: data.lastName,
        date_of_birth: data.dateOfBirth || "1900-01-01",
        enrollment_date: data.enrollmentDate || getTodayLocalYmd(),
        gender: data.gender,
        nationality: data.nationality,
        is_international: data.isInternational,
        passport_number: data.passportNumber,
        visa_status: data.visaStatus,
        grade: data.grade,
        batch_id: data.batchId,
        installments_count: 1, // Will be overridden manually
        parent1_name: data.parent1Name,
        parent1_relation: data.parent1Relation,
        parent1_occupation: data.parent1Occupation,
        parent1_whatsapp: data.parent1Whatsapp,
        parent1_contact: data.parent1Contact,
        address_line1: data.addressLine1,
        city: data.city,
        state: data.state,
        zip_code: data.zipCode,
        previous_school: data.previousSchool,
        last_grade_completed: data.lastGradeCompleted,
        reason_for_leaving: data.reasonForLeaving,
        previous_gpa: data.previousGpa,
        allergies: data.allergies,
        medical_conditions: data.medicalConditions,
        daily_medications: data.dailyMedications,
        emergency_contact_name: data.emergencyContactName,
        emergency_contact_relation: data.emergencyContactRelation,
        emergency_contact_number: data.emergencyContactNumber,
        fee_per_installment: parseFloat(data.feePerInstallmentAmount),
        fee_interval_months: parseInt(data.feeInstallmentGap, 10),
        fee_duration_value: data.feeDuration
          ? parseInt(data.feeDuration, 10)
          : null,
        fee_as_long_as_continues: data.feeAsLongAsContinues || false,
        photo_url: docUrls.photoUrl,
        birth_certificate_url: docUrls.birthCertificateUrl,
        transcript_url: docUrls.transcriptUrl,
        medical_record_url: docUrls.medicalRecordUrl,
        id_proof_url: docUrls.idProofUrl,
        status: "Active",
      };

      const { data: profileResp, error } = await api.addStudentProfile(payload);
      if (error) throw error;

      const activeProfileId =
        profileResp && profileResp.length > 0 ? profileResp[0].id : null;
      const actualStudentId =
        profileResp && profileResp.length > 0
          ? profileResp[0].student_id || profileResp[0].id
          : null;

      // 3. Generate Course Fee Invoices
      try {
        const feeAmount = parseFloat(data.feePerInstallmentAmount);
        const downpayment =
          data.downpaymentAmount && data.downpaymentAmount.trim() !== ""
            ? parseFloat(data.downpaymentAmount)
            : null;

        const invoicesToCreate = [];
        const todayStr =
          data.enrollmentDate || getTodayLocalYmd();

        let invoiceIndex = 1;
        let remaining = feeAmount;

        const downpaymentDateStr = data.downpaymentDate || todayStr;

        if (downpayment !== null && downpayment > 0) {
          invoicesToCreate.push({
            id: `INV-${actualStudentId || activeProfileId}-${Date.now()}-${invoiceIndex++}`,
            student_id: actualStudentId || activeProfileId,
            student_name: `${data.firstName} ${data.lastName}`,
            category: `Downpayment / Registration Fee`,
            amount: downpayment,
            due_date: downpaymentDateStr,
            status: "Unpaid",
          });
          remaining -= downpayment;
        }

        if (remaining > 0) {
          const isDivide = feeTab === "monthly" || data.divideRemaining;
          if (isDivide && data.targetEndMonth) {
            const actualCustomEmis = data.customEmis || getValues("customEmis");
            if (actualCustomEmis && actualCustomEmis.length > 0) {
              actualCustomEmis.forEach((emi) => {
                invoicesToCreate.push({
                  id: `INV-${actualStudentId || activeProfileId}-${Date.now()}-${invoiceIndex++}`,
                  student_id: actualStudentId || activeProfileId,
                  student_name: `${data.firstName} ${data.lastName}`,
                  category: emi.label,
                  amount: emi.amount,
                  due_date: emi.date,
                  status: "Unpaid",
                });
              });
            } else {
              // Fallback if component hasn't reported correctly
              const baseDateStr =
                data.downpaymentAmount &&
                parseFloat(data.downpaymentAmount) > 0
                  ? data.downpaymentDate || data.enrollmentDate
                  : data.enrollmentDate ||
                    new Date().toISOString().split("T")[0];
              const startDate = new Date(baseDateStr);
              const endDate = new Date(data.targetEndMonth);

              let monthsDiff =
                (endDate.getFullYear() - startDate.getFullYear()) * 12 +
                (endDate.getMonth() - startDate.getMonth());
              if (monthsDiff <= 0) monthsDiff = 1;
              else monthsDiff += 1;

              const emiAmount = remaining / monthsDiff;

              for (let i = 0; i < monthsDiff; i++) {
                const idue = new Date(
                  startDate.getFullYear(),
                  startDate.getMonth() + i,
                  startDate.getDate(),
                );
                const monthName = idue.toLocaleString("default", {
                  month: "long",
                  year: "numeric",
                });
                  const offset = idue.getTimezoneOffset();
                  const localDate = new Date(idue.getTime() - (offset*60*1000));
                  
                  invoicesToCreate.push({
                  id: `INV-${actualStudentId || activeProfileId}-${Date.now()}-${invoiceIndex++}`,
                  student_id: actualStudentId || activeProfileId,
                  student_name: `${data.firstName} ${data.lastName}`,
                  category: `${monthName} Fee`,
                  amount: parseFloat(emiAmount.toFixed(2)),
                  due_date: localDate.toISOString().split("T")[0],
                  status: "Unpaid",
                });
              }
            }
          } else {
            const actualAnnualEmis = data.annualEmis || getValues("annualEmis");
            if (actualAnnualEmis && actualAnnualEmis.length > 0) {
              actualAnnualEmis.forEach((emi, idx) => {
                invoicesToCreate.push({
                  id: `INV-${actualStudentId || activeProfileId}-${Date.now()}-${invoiceIndex++}`,
                  student_id: actualStudentId || activeProfileId,
                  student_name: `${data.firstName} ${data.lastName}`,
                  category: emi.label,
                  amount: emi.amount,
                  due_date: emi.date || todayStr,
                  status: "Unpaid",
                });
              });
            } else {
              invoicesToCreate.push({
                id: `INV-${actualStudentId || activeProfileId}-${Date.now()}-${invoiceIndex++}`,
                student_id: actualStudentId || activeProfileId,
                student_name: `${data.firstName} ${data.lastName}`,
                category:
                  downpayment !== null && downpayment > 0
                    ? `Remaining Course Fee Balance`
                    : `Total Tuition Fee`,
                amount: remaining,
                due_date: todayStr,
                status: "Unpaid",
              });
            }
          }
        }

        // Backend API call to replace invoices
        await api.overrideFees(
          actualStudentId || activeProfileId,
          data.batchId,
          invoicesToCreate
        );
      } catch (invoiceErr) {
        console.warn("Failed to generate custom invoices:", invoiceErr);
      }

      // Log activity
      const sessionUser = profile?.username || "Admin";
      await api.addActivityLog({
        action: `Admitted student: ${data.firstName} ${data.lastName}`,
        module: "Admission",
        time: new Date().toISOString(),
        user: sessionUser,
      });

      onSuccess();
      reset();
      setCurrentStep(1);
      setDocuments({});
    } catch (err: any) {
      console.error("Submission failed:", err);
      let message = err.message || "Unknown error";

      if (message.includes("row-level security")) {
        message =
          "Database Access Denied: Please run the updated SQL script to enable public admission submissions.";
      } else if (message.includes("Bucket not found")) {
        message =
          "Storage Error: The 'student-documents' bucket was not found. Please create it in your Supabase Storage dashboard.";
      }

      alert(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDropFile = (docType: string, file: File) => {
    setDocuments((prev) => ({ ...prev, [docType]: file }));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) {
          reset();
          setCurrentStep(1);
          setDocuments({});
          setFeeTab("monthly");
        }
      }}
    >
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="max-w-5xl p-0 overflow-hidden bg-white border border-slate-200/70 rounded-3xl shadow-2xl sm:rounded-3xl font-sans"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 h-full min-h-[650px]">
          {/* Sidebar */}
          <div className="md:col-span-4 lg:col-span-3 bg-slate-50/80 p-8 border-r border-slate-200/50 hidden md:flex flex-col relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1/3 bg-gradient-to-b from-blue-500/5 to-transparent pointer-events-none" />
            <h2 className="font-extrabold text-xl mb-10 tracking-tight text-slate-800 flex items-center gap-2">
              <GraduationCap className="h-6 w-6 text-amber-600" />
              Admission
            </h2>
            <div className="space-y-0 relative z-10">
              {STEPS.map((step, index) => {
                const Icon = step.icon;
                const isActive = currentStep === step.id;
                const isPassed = currentStep > step.id;
                return (
                  <div key={step.id} className="flex flex-col">
                    <div className="flex items-center gap-4 group">
                      <div
                        className={`h-10 w-10 shrink-0 rounded-2xl flex items-center justify-center border-2 transition-[background-color,border-color,color] duration-200 shadow-sm ${
                          isActive
                            ? "border-blue-500 bg-blue-500 text-white shadow-blue-500/20"
                            : isPassed
                              ? "border-blue-500 text-amber-600 bg-blue-50"
                              : "border-slate-200 bg-white text-slate-400 group-hover:border-slate-300"
                        }`}
                      >
                        {isPassed ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <Icon className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p
                          className={`text-sm font-bold transition-colors ${isActive ? "text-slate-900" : isPassed ? "text-slate-700" : "text-slate-400"}`}
                        >
                          {step.title}
                        </p>
                        <p
                          className={`text-[10px] uppercase font-black tracking-widest transition-colors ${isActive ? "text-amber-600" : "text-slate-400"}`}
                        >
                          Step {step.id}
                        </p>
                      </div>
                    </div>
                    {/* Connector line */}
                    {index < STEPS.length - 1 && (
                      <div className="h-8 w-10 flex justify-center my-1.5 opacity-50">
                        <div
                          className={`w-0.5 h-full rounded-full transition-colors ${isPassed ? "bg-blue-500" : "bg-slate-200"}`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-auto pt-12 relative z-10">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <p className="text-sm font-extrabold text-slate-800 mb-1 flex items-center gap-2">
                  <Info className="h-4 w-4 text-blue-500" /> Session Draft
                </p>
                <p className="text-[11px] text-slate-500 mb-4 leading-relaxed tracking-wide">
                  Your progress is kept in memory during this session. Closing this window will discard changes.
                </p>
              </div>
            </div>
          </div>

          {/* Form Content */}
          <div className="md:col-span-8 lg:col-span-9 p-8 md:p-10 flex flex-col max-h-[85vh] overflow-y-auto bg-white">
            {/* Mobile Progress */}
            <div className="md:hidden flex items-center justify-between mb-6">
              <p className="font-bold text-sm tracking-widest uppercase">
                Step {currentStep} of {STEPS.length}
              </p>
              <div className="flex gap-1">
                {STEPS.map((s) => (
                  <div
                    key={s.id}
                    className={`h-1.5 w-6 rounded-full ${s.id <= currentStep ? "bg-primary" : "bg-muted"}`}
                  />
                ))}
              </div>
            </div>

            <form
              className="flex-1 flex flex-col"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const target = e.target as HTMLElement;
                  if (target.tagName !== "TEXTAREA") {
                    if (currentStep < STEPS.length) {
                      e.preventDefault();
                      nextStep();
                    }
                  }
                }
              }}
              onSubmit={(e) => {
                e.preventDefault();
                if (currentStep < STEPS.length) {
                  nextStep();
                } else {
                  handleSubmit(onSubmit, (errors) => {
                    console.error("Form validation errors:", errors);
                    setIsSubmitting(false);
                  })(e);
                }
              }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentStep}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={APPLE_SPRING_SNAPPY}
                  className="flex-1"
                >
                  {/* STEP 1: Student Details */}
                  {currentStep === 1 && (
                    <div className="space-y-5">
                      <div className="flex flex-col items-center mb-6">
                        <div className="w-full max-w-[200px] mb-2">
                          <DocumentDropzone
                            docType="photo"
                            label="Student Photo"
                            file={documents.photo}
                            onDropFile={handleDropFile}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">
                          Profile Photo
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            First Name *
                          </label>
                          <Input
                            {...register("firstName")}
                            className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                          />
                          {errors.firstName && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.firstName.message}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Last Name *
                          </label>
                          <Input
                            {...register("lastName")}
                            className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                          />
                          {errors.lastName && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.lastName.message}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Date of Birth
                          </label>
                          <Controller
                            control={control}
                            name="dateOfBirth"
                            render={({ field }) => (
                              <LocalDateInput
                                value={field.value || ""}
                                onChange={field.onChange}
                                className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50 text-slate-700"
                              />
                            )}
                          />
                          {errors.dateOfBirth && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.dateOfBirth.message}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Admission Date *
                          </label>
                          <Controller
                            control={control}
                            name="enrollmentDate"
                            render={({ field }) => (
                              <LocalDateInput
                                value={field.value || ""}
                                onChange={field.onChange}
                                className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50 text-slate-700"
                              />
                            )}
                          />
                          {errors.enrollmentDate && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.enrollmentDate.message}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-5">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Gender *
                          </label>
                          <select
                            {...register("gender")}
                            className="w-full h-11 px-4 py-2 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-[border-color,box-shadow] text-slate-700"
                          >
                            <option value="">Select gender...</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                          {errors.gender && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.gender.message}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            School Name
                          </label>
                          <Input
                            {...register("grade")}
                            placeholder="e.g. St. Xavier's High School"
                            className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-white text-sm"
                          />
                          {errors.grade && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.grade.message}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-5 mt-2">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Select Batch *
                          </label>
                          <select
                            {...register("batchId")}
                            className="w-full h-11 px-4 py-2 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-[border-color,box-shadow] text-slate-700"
                          >
                            <option value="">
                              Select an assigned batch...
                            </option>
                            {availableBatches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} (₹{b.total_batch_amount})
                              </option>
                            ))}
                          </select>
                          {errors.batchId && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.batchId.message}
                            </span>
                          )}
                        </div>
                      </div>


                    </div>
                  )}

                  {/* STEP 3: Fee Structure */}
                  {currentStep === 3 && (
                    <div className="space-y-6">
                      <div className="space-y-2 border-b border-slate-200/60 pb-5">
                        <h3 className="font-extrabold text-sm tracking-tight text-slate-800">
                          Tuition Fee Setup
                        </h3>
                        <p className="text-sm text-slate-500">
                          Define the program fee structure for this student
                          admission.
                        </p>
                      </div>

                      <Tabs
                        value={feeTab || undefined}
                        onValueChange={(val) => {
                          setFeeTab(val);
                          setValue("divideRemaining", val === "monthly");
                        }}
                        className="w-full mt-2"
                      >
                        <TabsList className="grid w-full grid-cols-2 bg-slate-50 p-1 rounded-xl">
                          <TabsTrigger
                            value="monthly"
                            className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-blue-700 font-bold text-slate-500"
                          >
                            Monthly / Custom EMIs
                          </TabsTrigger>
                          <TabsTrigger
                            value="annual"
                            className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-blue-700 font-bold text-slate-500"
                          >
                            Annual Installment System
                          </TabsTrigger>
                        </TabsList>
                        {feeTab ? (
                          <div className="space-y-6 mt-6">
                            <TabsContent
                              value="monthly"
                              className="pt-0 border border-slate-200 rounded-xl p-5 bg-white mt-0 space-y-5 shadow-sm"
                            >
                              <div className="grid grid-cols-2 gap-5">
                                <div className="space-y-1.5">
                                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Monthly Fee Amount *
                                  </label>
                                  <div className="relative rounded-lg shadow-sm">
                                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                                      <IndianRupee className="h-4 w-4 text-slate-400" />
                                    </div>
                                    <Input
                                      type="number"
                                      {...register("monthlyFeeAmount")}
                                      placeholder="e.g. 5000"
                                      className="pl-9 h-10 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-lg bg-slate-50/30 font-medium"
                                    />
                                  </div>
                                  {errors.feePerInstallmentAmount && (
                                    <span className="text-[10px] text-destructive font-medium">
                                      {errors.feePerInstallmentAmount.message}
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-1.5">
                                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Target End Date *
                                  </label>
                                  <Controller
                                    control={control}
                                    name="targetEndMonth"
                                    render={({ field }) => (
                                      <LocalDateInput
                                        value={field.value || ""}
                                        onChange={field.onChange}
                                        className="h-10 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-lg bg-slate-50/30 font-medium text-slate-800"
                                      />
                                    )}
                                  />
                                </div>
                              </div>

                              {watch("targetEndMonth") && (
                                <div className="p-4 bg-gradient-to-r from-blue-50/70 to-teal-50/70 border border-blue-100 rounded-xl flex items-center justify-between shadow-sm/5 gap-3">
                                  <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 bg-blue-500/10 border border-blue-500/20 text-amber-600 rounded-xl flex items-center justify-center shrink-0">
                                      <Coins className="h-5 w-5" />
                                    </div>
                                    <div>
                                      <span className="text-[10px] uppercase font-black tracking-widest text-amber-600 block">
                                        Calculation Period
                                      </span>
                                      <span className="text-xs font-medium text-slate-500">
                                        Duration based on dates:
                                      </span>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-xl font-black text-slate-900 tracking-tight block">
                                      {(() => {
                                        const startDate = new Date(
                                          watch("enrollmentDate") ||
                                            new Date()
                                              .toISOString()
                                              .split("T")[0],
                                        );
                                        const endDate = new Date(
                                          watch("targetEndMonth") ||
                                            "2027-02-28",
                                        );
                                        let monthsDiff =
                                          (endDate.getFullYear() -
                                            startDate.getFullYear()) *
                                            12 +
                                          (endDate.getMonth() -
                                            startDate.getMonth());
                                        return monthsDiff <= 0
                                          ? 1
                                          : monthsDiff + 1;
                                      })()}{" "}
                                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider inline">
                                        Months
                                      </span>
                                    </span>
                                    <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block">
                                      Installments Due
                                    </span>
                                  </div>
                                </div>
                              )}

                              {parseFloat(watch("feePerInstallmentAmount")) >
                                0 &&
                                watch("targetEndMonth") && (
                                  <FeeEmiPreview
                                    isMonthlyMode={true}
                                    monthlyFeeAmount={
                                      parseFloat(
                                        watch("feePerInstallmentAmount"),
                                      ) || 0
                                    }
                                    targetEndMonth={
                                      watch("targetEndMonth") || "2027-02-28"
                                    }
                                    enrollmentDate={
                                      watch("downpaymentAmount") && parseFloat(watch("downpaymentAmount")) > 0
                                        ? watch("downpaymentDate") || watch("enrollmentDate")
                                        : watch("enrollmentDate")
                                    }
                                    onEmisChange={(emis) =>
                                      setValue("customEmis", emis)
                                    }
                                  />
                                )}
                            </TabsContent>

                            <TabsContent
                              value="annual"
                              className="pt-0 border border-slate-200 rounded-xl p-5 bg-white mt-0 space-y-5 shadow-sm"
                            >
                              <div className="grid grid-cols-2 gap-5 border border-slate-200/60 rounded-xl p-5 bg-slate-50/50 mb-2">
                                <div className="space-y-1.5">
                                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Total Course Fee *
                                  </label>
                                  <div className="relative rounded-lg shadow-sm">
                                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                                      <IndianRupee className="h-4 w-4 text-slate-400" />
                                    </div>
                                    <Input
                                      type="number"
                                      {...register("annualCourseFee")}
                                      placeholder="e.g. 50000"
                                      className="pl-9 h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-lg bg-white font-medium"
                                    />
                                  </div>
                                  {errors.feePerInstallmentAmount && (
                                    <span className="text-[10px] font-medium text-destructive">
                                      {errors.feePerInstallmentAmount.message}
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-1.5 col-span-1">
                                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    Reg / Downpayment
                                  </label>
                                  <div className="relative rounded-lg shadow-sm">
                                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                                      <IndianRupee className="h-4 w-4 text-slate-400" />
                                    </div>
                                    <Input
                                      type="number"
                                      {...register("downpaymentAmount")}
                                      placeholder="Optional (e.g. 10000)"
                                      className="pl-9 h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-lg bg-white font-medium text-slate-700"
                                    />
                                  </div>
                                </div>
                                {parseFloat(watch("downpaymentAmount") || "0") >
                                  0 && (
                                  <div className="space-y-1.5 col-span-1 hidden sm:block">
                                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                      Downpayment Date
                                    </label>
                                    <Controller
                                      control={control}
                                      name="downpaymentDate"
                                      render={({ field }) => (
                                        <LocalDateInput
                                          value={field.value || ""}
                                          onChange={field.onChange}
                                          className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-lg bg-white font-medium text-slate-700"
                                        />
                                      )}
                                    />
                                  </div>
                                )}
                              </div>

                              <div className="space-y-5 pt-3">
                                <div className="space-y-1.5 sm:w-2/3">
                                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                    EMI Frequency *
                                  </label>
                                  <div className="flex gap-3">
                                    <select
                                      {...register("annualEmiFrequency")}
                                      className="w-48 h-11 px-4 py-2 bg-slate-50/50 border border-slate-200 rounded-xl text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-[border-color,box-shadow] text-slate-700"
                                    >
                                      <option value="Monthly">Monthly</option>
                                      <option value="Quarterly">
                                        Quarterly
                                      </option>
                                      <option value="Half-Yearly">
                                        Half-Yearly
                                      </option>
                                      <option value="Annually">Annually</option>
                                      <option value="Custom">Custom</option>
                                    </select>

                                    {watch("annualEmiFrequency") ===
                                      "Custom" && (
                                      <>
                                        <div className="flex flex-col">
                                          <Input
                                            type="number"
                                            {...register(
                                              "annualEmiCustomTerms",
                                            )}
                                            placeholder="# Emis"
                                            className="w-20 font-mono h-11 border-slate-200 rounded-xl text-center"
                                          />
                                          <span className="text-[9px] font-bold tracking-wider text-slate-400 mt-1 uppercase text-center">
                                            Total EMIs
                                          </span>
                                        </div>
                                        <div className="flex flex-col">
                                          <Input
                                            type="number"
                                            {...register("annualEmiCustomGap")}
                                            placeholder="Gap"
                                            className="w-20 font-mono h-11 border-slate-200 rounded-xl text-center"
                                          />
                                          <span className="text-[9px] font-bold tracking-wider text-slate-400 mt-1 uppercase text-center">
                                            Gap (Mos)
                                          </span>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {!watch("divideRemaining") &&
                                  parseFloat(watch("feePerInstallmentAmount")) >
                                    0 && (
                                    <AnnualEmiPolicyMaker
                                      totalCourseFee={
                                        parseFloat(
                                          watch("feePerInstallmentAmount"),
                                        ) || 0
                                      }
                                      downpayment={
                                        parseFloat(
                                          watch("downpaymentAmount"),
                                        ) || 0
                                      }
                                      frequency={watch("annualEmiFrequency")}
                                      customTerms={
                                        watch("annualEmiCustomTerms")
                                          ? parseInt(
                                              watch("annualEmiCustomTerms"),
                                            )
                                          : undefined
                                      }
                                      customGap={
                                        watch("annualEmiCustomGap")
                                          ? parseInt(
                                              watch("annualEmiCustomGap"),
                                            )
                                          : undefined
                                      }
                                      enrollmentDate={
                                        watch("downpaymentAmount") && parseFloat(watch("downpaymentAmount")) > 0
                                          ? watch("downpaymentDate") || watch("enrollmentDate")
                                          : watch("enrollmentDate")
                                      }
                                      onPolicyChange={(emis) =>
                                        setValue("annualEmis", emis)
                                      }
                                    />
                                  )}
                              </div>
                            </TabsContent>
                          </div>
                        ) : (
                          <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-gray-250 rounded-lg bg-slate-50/50 mt-6">
                            Please select either{" "}
                            <strong className="text-slate-800">
                              Monthly / Custom EMIs
                            </strong>{" "}
                            or{" "}
                            <strong className="text-slate-800">
                              Annual Installment System
                            </strong>{" "}
                            to begin setting up tuition fees.
                          </div>
                        )}
                      </Tabs>
                    </div>
                  )}

                  {/* STEP 2: Parent & Address */}
                  {currentStep === 2 && (
                    <div className="space-y-6">
                      <div className="space-y-5 border-b border-slate-200/60 pb-6">
                        <h3 className="font-extrabold text-sm tracking-tight text-slate-800">
                          Primary Parent / Guardian
                        </h3>
                        <div className="grid grid-cols-2 gap-5">
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Full Name *
                            </label>
                            <Input
                              {...register("parent1Name")}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.parent1Name && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.parent1Name.message}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Relationship *
                            </label>
                            <Input
                              {...register("parent1Relation")}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.parent1Relation && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.parent1Relation.message}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Contact No. (10-Digit) *
                            </label>
                            <Input
                              {...register("parent1Contact")}
                              maxLength={10}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.parent1Contact && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.parent1Contact.message}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              WhatsApp Number
                            </label>
                            <Input
                              type="text"
                              {...register("parent1Whatsapp")}
                              placeholder="+91..."
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.parent1Whatsapp && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.parent1Whatsapp.message}
                              </span>
                            )}
                          </div>
                          <div className="col-span-2 space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Occupation
                            </label>
                            <Input
                              {...register("parent1Occupation")}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-5">
                        <h3 className="font-extrabold text-sm tracking-tight text-slate-800">
                          Residential Address
                        </h3>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Address Line 1 *
                          </label>
                          <Input
                            {...register("addressLine1")}
                            className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                          />
                          {errors.addressLine1 && (
                            <span className="text-[10px] font-medium text-destructive">
                              {errors.addressLine1.message}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-5">
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              City *
                            </label>
                            <Input
                              {...register("city")}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.city && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.city.message}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              State *
                            </label>
                            <Input
                              {...register("state")}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.state && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.state.message}
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Zip Code *
                            </label>
                            <Input
                              {...register("zipCode")}
                              className="h-11 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 rounded-xl bg-slate-50/50"
                            />
                            {errors.zipCode && (
                              <span className="text-[10px] font-medium text-destructive">
                                {errors.zipCode.message}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}


                </motion.div>
              </AnimatePresence>

              {/* Wizard Footer Navigation */}
              <div className="mt-auto pt-6 pb-2 border-t border-slate-200/60 flex justify-between items-center bg-white shrink-0 sticky bottom-0 z-20">
                <Button
                  type="button"
                  variant="outline"
                  onClick={prevStep}
                  disabled={currentStep === 1}
                  className="h-12 px-6 rounded-xl border-slate-200 text-slate-600 font-bold hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="mr-2 h-4 w-4" /> Back
                </Button>

                {currentStep < STEPS.length ? (
                  <Button
                    type="button"
                    onClick={nextStep}
                    className="h-12 px-8 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold tracking-wide shadow-md shadow-slate-900/10 cursor-pointer"
                  >
                    Next Step <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-12 px-8 rounded-xl bg-amber-600 hover:bg-blue-700 text-white font-bold tracking-wide shadow-md shadow-amber-600/20 cursor-pointer min-w-[160px]"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                        Processing...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" /> Complete
                        Admission
                      </>
                    )}
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
