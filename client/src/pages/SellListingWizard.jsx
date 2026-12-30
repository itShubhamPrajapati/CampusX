import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ImagePlus, RotateCcw, ShieldAlert, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Button } from '../components/ui/Button.jsx';
import Stepper, { Step } from '../components/ui/Stepper.jsx';
import { marketplaceApi } from '../features/marketplace/marketplaceApi.js';
import {
  LISTING_TYPE_OPTIONS,
  MARKETPLACE_CATEGORY_OPTIONS,
  STUDENT_CONDITION_OPTIONS,
  rupeesToPaise,
} from '../features/marketplace/marketplaceSchemas.js';
import { resolveMediaUrl } from '../utils/formatters.js';

export function SellListingWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failedUploadFiles, setFailedUploadFiles] = useState([]);
  const [reordering, setReordering] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'ACADEMIC',
    subcategory: '',
    brand: '',
    condition: 'LIKE_NEW',
    listingType: 'SALE',
    salePriceRupees: '',
    perDayRupees: '',
    perWeekRupees: '',
    depositRupees: '0',
    stockQuantity: '1',
    minRentalDays: '1',
    maxRentalDays: '14',
    pickupLocation: '',
    pickupInstructions: '',
    ownershipDeclared: true,
  });

  const offersSale = form.listingType === 'SALE' || form.listingType === 'SALE_AND_RENT';
  const offersRent = form.listingType === 'RENT' || form.listingType === 'SALE_AND_RENT';

  function buildPayload() {
    return {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      subcategory: form.subcategory.trim(),
      brand: form.brand.trim(),
      condition: form.condition,
      listingType: form.listingType,
      salePricePaise: offersSale ? rupeesToPaise(form.salePriceRupees) : null,
      pricing: {
        perDayPaise: offersRent ? rupeesToPaise(form.perDayRupees) : null,
        perWeekPaise:
          offersRent && form.perWeekRupees !== '' ? rupeesToPaise(form.perWeekRupees) : null,
      },
      depositPaise: offersRent ? rupeesToPaise(form.depositRupees || '0') : 0,
      stockQuantity: Number(form.stockQuantity || 1),
      minRentalDays: Number(form.minRentalDays || 1),
      maxRentalDays: Number(form.maxRentalDays || 14),
      pickupLocation: form.pickupLocation.trim(),
      pickupInstructions: form.pickupInstructions.trim(),
      ownershipDeclared: Boolean(form.ownershipDeclared),
    };
  }

  async function saveDraftAndProceed(nextStep) {
    setSaving(true);
    try {
      const payload = buildPayload();
      const res = draft?.id
        ? await marketplaceApi.updateListing(draft.id, payload)
        : await marketplaceApi.createListing(payload);
      setDraft(res.data.item);
      setStep(nextStep);
    } catch (err) {
      toast.error(err?.message || 'Check listing fields before continuing.');
    } finally {
      setSaving(false);
    }
  }

  const isDirty = Boolean(
    !submitted &&
      (form.title.trim() ||
        form.description.trim() ||
        form.salePriceRupees ||
        form.perDayRupees ||
        form.pickupLocation.trim() ||
        draft?.id)
  );

  useEffect(() => {
    if (!isDirty) return undefined;
    function handleBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  async function uploadFiles(rawFiles) {
    const files = Array.from(rawFiles || []).filter((f) => f.type?.startsWith('image/'));
    if (!files.length || !draft?.id) {
      if (rawFiles?.length && !files.length) {
        toast.error('Only image files (JPEG, PNG, WebP) can be uploaded.');
      }
      return;
    }
    setUploading(true);
    try {
      const res = await marketplaceApi.uploadListingImages(draft.id, files);
      setDraft(res.data.item);
      setFailedUploadFiles([]);
      toast.success('Product photo(s) uploaded.');
    } catch (err) {
      setFailedUploadFiles(files);
      toast.error(err?.message || 'Image upload failed. You can retry without re-selecting.');
    } finally {
      setUploading(false);
    }
  }

  async function handleMoveImage(index, direction) {
    if (!draft?.id || !draft.images?.length || reordering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draft.images.length) return;
    const nextImages = [...draft.images];
    const [moved] = nextImages.splice(index, 1);
    nextImages.splice(targetIndex, 0, moved);
    setReordering(true);
    try {
      const res = await marketplaceApi.reorderListingImages(
        draft.id,
        nextImages.map((img) => img.id)
      );
      setDraft(res.data.item);
      toast.success(targetIndex === 0 ? 'Updated cover photo.' : 'Photo order updated.');
    } catch (err) {
      toast.error(err?.message || 'Could not save new image order.');
    } finally {
      setReordering(false);
    }
  }

  async function handleImageUpload(e) {
    await uploadFiles(e.target.files);
    e.target.value = '';
  }

  async function handleDrop(e) {
    e.preventDefault();
    setDragActive(false);
    await uploadFiles(e.dataTransfer?.files);
  }

  async function handleRemoveImage(imageId) {
    if (!draft?.id) return;
    try {
      const res = await marketplaceApi.deleteListingImage(draft.id, imageId);
      setDraft(res.data.item);
      toast.success('Photo removed.');
    } catch (err) {
      toast.error(err?.message || 'Could not remove photo.');
    }
  }

  async function handleSubmitForApproval() {
    if (!draft?.id) return;
    if (!draft.images || draft.images.length < 1) {
      toast.error('Upload at least 1 clear product photo before submitting.');
      return;
    }
    setSaving(true);
    try {
      const res = await marketplaceApi.submitListing(draft.id);
      setDraft(res.data.item);
      setSubmitted(true);
      toast.success('Listing submitted for campus admin approval.');
    } catch (err) {
      toast.error(err?.message || 'Submission failed.');
    } finally {
      setSaving(false);
    }
  }

  if (submitted) {
    return (
      <PageContainer className="py-10">
        <div className="mx-auto max-w-xl rounded-2xl border border-outline bg-surface p-8 text-center shadow-card">
          <CheckCircle2 className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
          <h1 className="mt-4 font-headline text-2xl font-extrabold text-on-surface">
            Listing Submitted for Admin Approval
          </h1>
          <p className="mt-2 text-sm text-secondary-text">
            Your listing <strong>&ldquo;{draft?.title}&rdquo;</strong> is now in{' '}
            <strong>PENDING_APPROVAL</strong> status. Once reviewed by your campus admin, it will go
            live on CampusX.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => navigate('/dashboard/marketplace')}>
              View My Marketplace
            </Button>
            <Button variant="outline" onClick={() => navigate('/buy')}>
              Browse Marketplace
            </Button>
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <div className="bg-background py-8 sm:py-10">
      <PageContainer className="max-w-3xl">
        <div className="mb-6 space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-secondary-text">
            Student Seller Studio
          </p>
          <h1 className="font-headline text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
            Sell or Rent Out Your Used Gear
          </h1>
          <p className="text-sm text-secondary-text">
            Students may list genuine personal used items for sale, rent, or both. Brand-new sealed
            merchandise is reserved for the Official College Store.
          </p>
        </div>

        <Stepper
          theme="light"
          step={step}
          onStepChange={(s) => setStep(s)}
          disableStepIndicators
          showFooter={false}
          width="100%"
        >
          <Step title="Basics" description="Title & condition">
            <div className="space-y-4 py-2">
              <div>
                <label htmlFor="sell-title" className="mb-1 block text-xs font-bold text-on-surface">
                  Product Title *
                </label>
                <input
                  id="sell-title"
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., Casio fx-991EX Scientific Calculator"
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sell-category" className="mb-1 block text-xs font-bold text-on-surface">
                    Category *
                  </label>
                  <select
                    id="sell-category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3 text-sm text-on-surface"
                  >
                    {MARKETPLACE_CATEGORY_OPTIONS.filter((c) => c.value !== 'ALL').map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sell-condition" className="mb-1 block text-xs font-bold text-on-surface">
                    Item Condition *
                  </label>
                  <select
                    id="sell-condition"
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3 text-sm text-on-surface"
                  >
                    {STUDENT_CONDITION_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sell-brand" className="mb-1 block text-xs font-bold text-on-surface">
                    Brand / Publisher
                  </label>
                  <input
                    id="sell-brand"
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="e.g., Casio, Canon, Pearson"
                    className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm text-on-surface"
                  />
                </div>
                <div>
                  <label htmlFor="sell-subcat" className="mb-1 block text-xs font-bold text-on-surface">
                    Subcategory
                  </label>
                  <input
                    id="sell-subcat"
                    type="text"
                    value={form.subcategory}
                    onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                    placeholder="e.g., Textbooks, Electronics"
                    className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm text-on-surface"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sell-desc" className="mb-1 block text-xs font-bold text-on-surface">
                  Description (min 20 characters) *
                </label>
                <textarea
                  id="sell-desc"
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe usage history, included accessories, or any wear clearly..."
                  className="w-full rounded-xl border border-outline bg-surface p-3.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    if (form.title.trim().length < 5 || form.description.trim().length < 20) {
                      toast.error('Provide a title (5+ chars) and description (20+ chars).');
                      return;
                    }
                    setStep(2);
                  }}
                >
                  Continue to Pricing
                </Button>
              </div>
            </div>
          </Step>

          <Step title="Pricing" description="Sale & rental rates">
            <div className="space-y-4 py-2">
              <div>
                <p className="mb-2 text-xs font-bold text-on-surface">How do you want to list it? *</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {LISTING_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setForm({ ...form, listingType: opt.value })}
                      className={[
                        'rounded-xl border p-3 text-left text-xs font-bold transition-colors',
                        form.listingType === opt.value
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-outline bg-surface text-on-surface hover:border-primary/40',
                      ].join(' ')}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {offersSale && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-outline bg-background p-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sell-price" className="mb-1 block text-xs font-bold text-on-surface">
                      Sale Price (₹) *
                    </label>
                    <input
                      id="sell-price"
                      type="number"
                      min="1"
                      value={form.salePriceRupees}
                      onChange={(e) => setForm({ ...form, salePriceRupees: e.target.value })}
                      placeholder="e.g., 650"
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                  <div>
                    <label htmlFor="sell-qty" className="mb-1 block text-xs font-bold text-on-surface">
                      Stock Quantity *
                    </label>
                    <input
                      id="sell-qty"
                      type="number"
                      min="1"
                      max="100"
                      value={form.stockQuantity}
                      onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                </div>
              )}

              {offersRent && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-outline bg-background p-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="rent-day" className="mb-1 block text-xs font-bold text-on-surface">
                      Daily Rate (₹/day) *
                    </label>
                    <input
                      id="rent-day"
                      type="number"
                      min="1"
                      value={form.perDayRupees}
                      onChange={(e) => setForm({ ...form, perDayRupees: e.target.value })}
                      placeholder="e.g., 50"
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                  <div>
                    <label htmlFor="rent-week" className="mb-1 block text-xs font-bold text-on-surface">
                      Weekly Rate (₹)
                    </label>
                    <input
                      id="rent-week"
                      type="number"
                      min="1"
                      value={form.perWeekRupees}
                      onChange={(e) => setForm({ ...form, perWeekRupees: e.target.value })}
                      placeholder="Optional"
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                  <div>
                    <label htmlFor="rent-deposit" className="mb-1 block text-xs font-bold text-on-surface">
                      Security Deposit (₹)
                    </label>
                    <input
                      id="rent-deposit"
                      type="number"
                      min="0"
                      value={form.depositRupees}
                      onChange={(e) => setForm({ ...form, depositRupees: e.target.value })}
                      className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm tabular-nums text-on-surface"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button type="button" variant="primary" onClick={() => setStep(3)}>
                  Continue to Pickup &amp; Rules
                </Button>
              </div>
            </div>
          </Step>

          <Step title="Pickup" description="Location & safety">
            <div className="space-y-4 py-2">
              <div>
                <label htmlFor="sell-pickup" className="mb-1 block text-xs font-bold text-on-surface">
                  Campus Pickup Location *
                </label>
                <input
                  id="sell-pickup"
                  type="text"
                  value={form.pickupLocation}
                  onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}
                  placeholder="e.g., Central Library Porch, Engineering Block B"
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm text-on-surface"
                />
              </div>

              <div>
                <label htmlFor="sell-inst" className="mb-1 block text-xs font-bold text-on-surface">
                  Pickup Instructions (optional)
                </label>
                <input
                  id="sell-inst"
                  type="text"
                  value={form.pickupInstructions}
                  onChange={(e) => setForm({ ...form, pickupInstructions: e.target.value })}
                  placeholder="e.g., Available Mon-Fri between 12 PM and 2 PM"
                  className="min-h-[42px] w-full rounded-xl border border-outline bg-surface px-3.5 text-sm text-on-surface"
                />
              </div>

              <div className="rounded-xl border border-outline bg-background p-4 text-xs text-secondary-text">
                <p className="flex items-center gap-1.5 font-bold text-on-surface">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  Campus Marketplace Safety Policy
                </p>
                <p className="mt-1">
                  Weapons, fireworks/explosives, hazardous chemicals, alcohol, nicotine/vapes, drugs,
                  and counterfeit goods are strictly prohibited and automatically blocked.
                </p>
                <label className="mt-3 flex cursor-pointer items-start gap-2 font-semibold text-on-surface">
                  <input
                    type="checkbox"
                    checked={form.ownershipDeclared}
                    onChange={(e) => setForm({ ...form, ownershipDeclared: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-black"
                  />
                  <span>
                    I confirm this is my genuine personal item and meets campus listing policies.
                  </span>
                </label>
              </div>

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={saving}
                  onClick={() => {
                    if (form.pickupLocation.trim().length < 3 || !form.ownershipDeclared) {
                      toast.error('Enter a pickup location and accept the ownership declaration.');
                      return;
                    }
                    saveDraftAndProceed(4);
                  }}
                >
                  Save Draft &amp; Upload Photos
                </Button>
              </div>
            </div>
          </Step>

          <Step title="Photos" description="1–5 product images">
            <div className="space-y-4 py-2">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={[
                  'rounded-2xl border-2 border-dashed p-6 text-center transition-colors',
                  dragActive ? 'border-primary bg-secondary-container/60' : 'border-outline bg-background',
                ].join(' ')}
              >
                <ImagePlus className="mx-auto h-8 w-8 text-secondary-text" aria-hidden="true" />
                <p className="mt-2 text-sm font-bold text-on-surface">
                  Drag &amp; Drop or Select Product Photos (1–5)
                </p>
                <p className="mt-1 text-xs text-secondary-text">
                  JPEG, PNG, or WebP up to 5 MB each. First photo is used as your Cover image — use
                  the arrows below to reorder.
                </p>
                <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-on-primary">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {uploading ? 'Uploading...' : 'Select Photos'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
                {failedUploadFiles.length > 0 && (
                  <div className="mt-3">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      isLoading={uploading}
                      onClick={() => uploadFiles(failedUploadFiles)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry failed upload ({failedUploadFiles.length})
                    </Button>
                  </div>
                )}
              </div>

              {draft?.images?.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {draft.images.map((img, index) => (
                    <div
                      key={img.id}
                      className="relative overflow-hidden rounded-xl border border-outline bg-surface p-2"
                    >
                      {index === 0 && (
                        <span className="absolute left-2 top-2 z-10 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-primary">
                          Cover
                        </span>
                      )}
                      <img
                        src={resolveMediaUrl(img.url)}
                        alt={img.alt || draft.title}
                        className="aspect-square w-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(img.id)}
                        aria-label="Remove uploaded photo"
                        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-outline bg-surface text-on-surface shadow-sm"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      {draft.images.length > 1 && (
                        <div className="mt-2 flex items-center justify-between gap-1 border-t border-outline pt-2">
                          <button
                            type="button"
                            disabled={index === 0 || reordering}
                            onClick={() => handleMoveImage(index, -1)}
                            aria-label="Move photo left"
                            className="inline-flex h-7 flex-1 items-center justify-center rounded-md border border-outline bg-background text-on-surface disabled:opacity-40"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={index === draft.images.length - 1 || reordering}
                            onClick={() => handleMoveImage(index, 1)}
                            aria-label="Move photo right"
                            className="inline-flex h-7 flex-1 items-center justify-center rounded-md border border-outline bg-background text-on-surface disabled:opacity-40"
                          >
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(3)}>
                  Back
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    if (!draft?.images?.length) {
                      toast.error('Please upload at least 1 product photo first.');
                      return;
                    }
                    setStep(5);
                  }}
                >
                  Review &amp; Submit
                </Button>
              </div>
            </div>
          </Step>

          <Step title="Submit" description="Final review">
            <div className="space-y-4 py-2">
              <div className="overflow-hidden rounded-2xl border border-outline bg-background">
                {draft?.images?.[0] && (
                  <div className="flex aspect-[16/9] items-center justify-center border-b border-outline bg-surface p-4">
                    <img
                      src={resolveMediaUrl(draft.images[0].url)}
                      alt={draft?.title || form.title}
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}
                <div className="space-y-2 p-5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-primary">
                      Preview Listing
                    </span>
                    <span className="rounded-full border border-outline bg-surface px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface">
                      {draft?.listingType || form.listingType}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-on-surface">
                    {draft?.title || form.title}
                  </h3>
                  <p className="text-xs font-medium text-secondary-text">
                    {draft?.category || form.category} • {draft?.condition || form.condition} • Qty{' '}
                    {draft?.stockQuantity ?? form.stockQuantity} • {draft?.images?.length || 0} photo(s)
                  </p>
                  <div className="flex flex-wrap gap-3 text-xs font-bold tabular-nums text-on-surface">
                    {offersSale && form.salePriceRupees && <span>Sale: ₹{form.salePriceRupees}</span>}
                    {offersRent && form.perDayRupees && <span>Rent: ₹{form.perDayRupees}/day</span>}
                  </div>
                  <p className="text-xs leading-relaxed text-on-surface/85">
                    {draft?.description || form.description}
                  </p>
                  <p className="text-[11px] text-secondary-text">
                    Pickup: {draft?.pickupLocation || form.pickupLocation}
                  </p>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(4)}>
                  Back
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={saving}
                  onClick={handleSubmitForApproval}
                >
                  Submit for Admin Approval
                </Button>
              </div>
            </div>
          </Step>
        </Stepper>
      </PageContainer>
    </div>
  );
}
