'use client';

import { useCallback, useState } from 'react';

function buildDefaultFields() {
  return [
    {
      field_key: 'instansi',
      label: 'Asal Instansi / Unit',
      description: '',
      placeholder: 'Masukkan nama instansi',
      field_type: 'text',
      options: [],
      config: {},
      is_required: true,
    },
  ];
}

export function buildDefaultMembersConfig() {
  return {
    min_members: 1,
    max_members: 5,
    sub_fields: [
      {
        key: 'nama_anggota',
        label: 'Nama Lengkap Anggota',
        type: 'text',
        is_required: true,
        options: [],
      },
      {
        key: 'identitas_anggota',
        label: 'NIM / NIP / Jabatan',
        type: 'text',
        is_required: false,
        options: [],
      },
    ],
  };
}

export function buildDefaultLinearScaleConfig() {
  return {
    min_scale: 1,
    max_scale: 5,
    min_label: 'Sangat Tidak Setuju',
    max_label: 'Sangat Setuju',
  };
}

export function buildDefaultPageTheme() {
  return {
    base_mode: 'default',
    solid_color: '#F4F4F5',
    gradient_colors: ['#18181B', '#3F3F46'],
    gradient_angle: 135,
    bg_image_path: null,
    bg_image_opacity: 0.45,
    bg_overlay_opacity: 0.25,
    enable_blobs: false,
    blob_count: 3,
    blob_opacity: 0.18,
    blob_colors: ['#2563EB', '#71717A'],
    enable_pattern: false,
    pattern_type: 'grid',
    pattern_size: 28,
    pattern_opacity: 0.12,
  };
}

function createUniqueFieldKey(prefix = 'field') {
  const rand = Math.random().toString(36).slice(2, 6);
  const stamp = Date.now().toString().slice(-4);
  return `${prefix}_${stamp}_${rand}`;
}

export function useFormBuilder(
  initialForm = null,
  paymentMethods = [],
  paymentCoas = [],
  revenueCoas = [],
  discountCoas = []
) {
  const [formType, setFormType] = useState(
    initialForm?.id ? (initialForm.form_type === 'standard' ? 'standard' : 'payment') : null
  );
  const [title, setTitle] = useState(initialForm?.title || '');
  const [customSlug, setCustomSlug] = useState(initialForm?.custom_slug || '');
  const [descriptionMd, setDescriptionMd] = useState(initialForm?.description_md || '');
  const [isPublished, setIsPublished] = useState(
    typeof initialForm?.is_published === 'boolean' ? initialForm.is_published : true
  );

  // Header Image (Crop)
  const [headerImagePath, setHeaderImagePath] = useState(initialForm?.header_image_path || null);
  const [headerImageBase64, setHeaderImageBase64] = useState(null);
  const [headerPreviewUrl, setHeaderPreviewUrl] = useState(
    initialForm?.header_signed_url || null
  );
  const [clearHeaderImage, setClearHeaderImage] = useState(false);

  // Page Theme & Background Image
  const [pageTheme, setPageTheme] = useState(() => ({
    ...buildDefaultPageTheme(),
    ...(initialForm?.page_theme_json || {}),
  }));
  const [bgImageBase64, setBgImageBase64] = useState(null);
  const [bgPreviewUrl, setBgPreviewUrl] = useState(initialForm?.bg_signed_url || null);
  const [clearBgImage, setClearBgImage] = useState(false);

  // Harga, Qty, Bukti Transfer & Diskon
  const [unitAmount, setUnitAmount] = useState(initialForm?.unit_amount || '0.00');
  const [enableQty, setEnableQty] = useState(
    typeof initialForm?.enable_qty === 'boolean'
      ? initialForm.enable_qty
      : Boolean(initialForm?.allow_variable_qty)
  );
  const [maxQty, setMaxQty] = useState(initialForm?.max_qty || 5);
  const [requirePaymentProof, setRequirePaymentProof] = useState(
    typeof initialForm?.require_payment_proof === 'boolean'
      ? initialForm.require_payment_proof
      : true
  );

  const [discountType, setDiscountType] = useState(initialForm?.discount_type || 'none');
  const [discountValue, setDiscountValue] = useState(initialForm?.discount_value || '0.00');
  const [discountMode, setDiscountMode] = useState(
    initialForm?.discount_mode || 'accounting'
  );
  const [discountCoaId, setDiscountCoaId] = useState(
    initialForm?.discount_coa_id || discountCoas[0]?.id || ''
  );
  const [compareAtAmount, setCompareAtAmount] = useState(
    initialForm?.compare_at_amount || ''
  );

  const [revenueCoaId, setRevenueCoaId] = useState(
    initialForm?.revenue_coa_id || revenueCoas[0]?.id || ''
  );

  const [allowedPaymentMethodIds, setAllowedPaymentMethodIds] = useState(() => {
    if (
      Array.isArray(initialForm?.allowed_payment_method_ids) &&
      initialForm.allowed_payment_method_ids.length > 0
    ) {
      return initialForm.allowed_payment_method_ids;
    }
    return paymentMethods.map((m) => m.id);
  });

  const [allowedPaymentCoaIds, setAllowedPaymentCoaIds] = useState(
    initialForm?.allowed_payment_coa_ids || paymentCoas.map((c) => c.id)
  );

  const [fields, setFields] = useState(() =>
    Array.isArray(initialForm?.fields) && initialForm.fields.length > 0
      ? initialForm.fields.map((f) => ({
          ...f,
          description: f.description || '',
          options: Array.isArray(f.options) ? f.options : [],
          config: f.config && typeof f.config === 'object' ? f.config : {},
        }))
      : buildDefaultFields()
  );

  const selectCroppedHeader = useCallback((base64DataUrl) => {
    setHeaderImageBase64(base64DataUrl);
    setHeaderPreviewUrl(base64DataUrl);
    setClearHeaderImage(false);
  }, []);

  const markHeaderSaved = useCallback((savedPath) => {
    setHeaderImagePath(savedPath || null);
    setHeaderImageBase64(null);
    setClearHeaderImage(false);
  }, []);

  const removeHeaderImage = useCallback(() => {
    setHeaderImageBase64(null);
    setHeaderPreviewUrl(null);
    setHeaderImagePath(null);
    setClearHeaderImage(true);
  }, []);

  const updatePageTheme = useCallback((patch) => {
    setPageTheme((prev) => ({ ...prev, ...patch }));
  }, []);

  const selectBgImage = useCallback((base64DataUrl) => {
    setBgImageBase64(base64DataUrl);
    setBgPreviewUrl(base64DataUrl);
    setClearBgImage(false);
  }, []);

  const removeBgImage = useCallback(() => {
    setBgImageBase64(null);
    setBgPreviewUrl(null);
    setClearBgImage(true);
    setPageTheme((prev) => ({ ...prev, bg_image_path: null }));
  }, []);

  const addField = useCallback((type = 'text', insertAfterIndex = null) => {
    const isChoice = type === 'select' || type === 'radio' || type === 'checkbox';
    const newField = {
      field_key: createUniqueFieldKey(type === 'section' ? 'sec' : 'fld'),
      label:
        type === 'section'
          ? 'Judul Bagian / Halaman Baru'
          : type === 'members'
            ? 'Daftar Anggota Tim / Peserta'
            : 'Pertanyaan Baru',
      description: '',
      placeholder: '',
      field_type: type,
      options: isChoice ? ['Opsi 1', 'Opsi 2'] : [],
      config:
        type === 'members'
          ? buildDefaultMembersConfig()
          : type === 'linear_scale'
            ? buildDefaultLinearScaleConfig()
            : {},
      is_required: type === 'section' ? false : true,
    };

    setFields((prev) => {
      if (insertAfterIndex === null || insertAfterIndex < 0 || insertAfterIndex >= prev.length) {
        return [...prev, newField];
      }
      const next = [...prev];
      next.splice(insertAfterIndex + 1, 0, newField);
      return next;
    });
  }, []);

  const changeFieldType = useCallback((index, nextType) => {
    setFields((prev) =>
      prev.map((f, i) => {
        if (i !== index) return f;
        const isChoice =
          nextType === 'select' || nextType === 'radio' || nextType === 'checkbox';
        const nextOptions = isChoice
          ? f.options?.length > 0
            ? f.options
            : ['Opsi 1', 'Opsi 2']
          : [];

        let nextConfig = {};
        if (nextType === 'members') {
          nextConfig = f.config?.sub_fields ? f.config : buildDefaultMembersConfig();
        } else if (nextType === 'linear_scale') {
          nextConfig =
            f.config?.max_scale !== undefined ? f.config : buildDefaultLinearScaleConfig();
        }

        return {
          ...f,
          field_type: nextType,
          options: nextOptions,
          config: nextConfig,
          is_required: nextType === 'section' ? false : f.is_required,
        };
      })
    );
  }, []);

  const updateField = useCallback((index, patch) => {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }, []);

  const updateFieldConfig = useCallback((index, configPatch) => {
    setFields((prev) =>
      prev.map((f, i) =>
        i === index
          ? {
              ...f,
              config: {
                ...(f.config || {}),
                ...configPatch,
              },
            }
          : f
      )
    );
  }, []);

  const duplicateField = useCallback((index) => {
    setFields((prev) => {
      const source = prev[index];
      if (!source) return prev;
      const cloned = {
        ...JSON.parse(JSON.stringify(source)),
        field_key: createUniqueFieldKey(source.field_type === 'section' ? 'sec' : 'fld'),
        label: `${source.label} (Salinan)`,
      };
      const next = [...prev];
      next.splice(index + 1, 0, cloned);
      return next;
    });
  }, []);

  const moveFieldUp = useCallback((index) => {
    if (index <= 0) return;
    setFields((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  }, []);

  const moveFieldDown = useCallback((index) => {
    setFields((prev) => {
      if (index < 0 || index >= prev.length - 1) return prev;
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  }, []);

  const removeField = useCallback((index) => {
    setFields((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }, []);

  const togglePaymentMethodId = useCallback((methodId) => {
    setAllowedPaymentMethodIds((prev) =>
      prev.includes(methodId) ? prev.filter((id) => id !== methodId) : [...prev, methodId]
    );
  }, []);

  const togglePaymentCoaId = useCallback((coaId) => {
    setAllowedPaymentCoaIds((prev) =>
      prev.includes(coaId) ? prev.filter((id) => id !== coaId) : [...prev, coaId]
    );
  }, []);

  const reset = useCallback(() => {
    setFormType(null);
    setTitle('');
    setCustomSlug('');
    setDescriptionMd('');
    setIsPublished(true);
    setHeaderImagePath(null);
    setHeaderImageBase64(null);
    setHeaderPreviewUrl(null);
    setClearHeaderImage(false);
    setPageTheme(buildDefaultPageTheme());
    setBgImageBase64(null);
    setBgPreviewUrl(null);
    setClearBgImage(false);
    setUnitAmount('0.00');
    setEnableQty(false);
    setMaxQty(5);
    setRequirePaymentProof(true);
    setDiscountType('none');
    setDiscountValue('0.00');
    setDiscountMode('accounting');
    setDiscountCoaId(discountCoas[0]?.id || '');
    setCompareAtAmount('');
    setRevenueCoaId(revenueCoas[0]?.id || '');
    setAllowedPaymentMethodIds(paymentMethods.map((m) => m.id));
    setAllowedPaymentCoaIds(paymentCoas.map((c) => c.id));
    setFields(buildDefaultFields());
  }, [discountCoas, paymentCoas, paymentMethods, revenueCoas]);

  return {
    formType,
    setFormType,
    title,
    setTitle,
    customSlug,
    setCustomSlug,
    descriptionMd,
    setDescriptionMd,
    isPublished,
    setIsPublished,
    headerImagePath,
    headerImageBase64,
    headerPreviewUrl,
    clearHeaderImage,
    selectCroppedHeader,
    markHeaderSaved,
    removeHeaderImage,
    pageTheme,
    updatePageTheme,
    bgImageBase64,
    bgPreviewUrl,
    clearBgImage,
    selectBgImage,
    removeBgImage,
    unitAmount,
    setUnitAmount,
    enableQty,
    setEnableQty,
    maxQty,
    setMaxQty,
    requirePaymentProof,
    setRequirePaymentProof,
    discountType,
    setDiscountType,
    discountValue,
    setDiscountValue,
    discountMode,
    setDiscountMode,
    discountCoaId,
    setDiscountCoaId,
    compareAtAmount,
    setCompareAtAmount,
    revenueCoaId,
    setRevenueCoaId,
    allowedPaymentMethodIds,
    togglePaymentMethodId,
    allowedPaymentCoaIds,
    togglePaymentCoaId,
    fields,
    addField,
    changeFieldType,
    updateField,
    updateFieldConfig,
    duplicateField,
    moveFieldUp,
    moveFieldDown,
    removeField,
    reset,
  };
}
