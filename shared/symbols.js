/* SCS Shared — Единая палитра символов LaTeX (для editor.html и presentations/slides.html) */
(function (global) {
  const SYMBOL_CATEGORIES = [
    {
      name: "Кванторы",
      items: [
        ["∀", "\\forall "], ["∃", "\\exists "], ["∄", "\\nexists "], ["¬", "\\neg "],
        ["∧", "\\land "], ["∨", "\\lor "], ["⊻", "\\veebar "], ["⊤", "\\top "], ["⊥", "\\bot "],
        ["⊢", "\\vdash "], ["⊨", "\\vDash "], ["⊭", "\\nvDash "], ["≡", "\\equiv "],
        ["∴", "\\therefore "], ["∵", "\\because "], ["∎", "\\blacksquare "], ["□", "\\square "]
      ]
    },
    {
      name: "Стрелки",
      items: [
        ["→", "\\to "], ["←", "\\leftarrow "], ["↔", "\\leftrightarrow "],
        ["⇒", "\\Rightarrow "], ["⇐", "\\Leftarrow "], ["⇔", "\\Leftrightarrow "],
        ["↦", "\\mapsto "], ["⟶", "\\longrightarrow "], ["⟵", "\\longleftarrow "],
        ["⟹", "\\Longrightarrow "], ["⟸", "\\Longleftarrow "], ["⟺", "\\Longleftrightarrow "],
        ["↑", "\\uparrow "], ["↓", "\\downarrow "], ["↕", "\\updownarrow "],
        ["↗", "\\nearrow "], ["↘", "\\searrow "], ["↙", "\\swarrow "], ["↖", "\\nwarrow "],
        ["↪", "\\hookrightarrow "], ["↩", "\\hookleftarrow "], ["↠", "\\twoheadrightarrow "]
      ]
    },
    {
      name: "Множества",
      items: [
        ["∈", "\\in "], ["∉", "\\notin "], ["∋", "\\ni "], ["⊂", "\\subset "], ["⊆", "\\subseteq "],
        ["⊊", "\\subsetneq "], ["⊃", "\\supset "], ["⊇", "\\supseteq "], ["⊋", "\\supsetneq "],
        ["∪", "\\cup "], ["∩", "\\cap "], ["⋃", "\\bigcup "], ["⋂", "\\bigcap "],
        ["∅", "\\emptyset "], ["∖", "\\setminus "], ["×", "\\times "], ["ℵ", "\\aleph "],
        ["ℝ", "\\mathbb{R}"], ["ℕ", "\\mathbb{N}"], ["ℤ", "\\mathbb{Z}"], ["ℚ", "\\mathbb{Q}"],
        ["ℂ", "\\mathbb{C}"], ["ℙ", "\\mathbb{P}"], ["𝔼", "\\mathbb{E}"], ["𝔽", "\\mathbb{F}"],
        ["𝕀", "\\mathbb{I}"], ["𝕂", "\\mathbb{K}"]
      ]
    },
    {
      name: "Отношения",
      items: [
        ["∈", "\\in "], ["∉", "\\notin "], ["∋", "\\ni "], ["∌", "\\notni "],
        ["⊂", "\\subset "], ["⊆", "\\subseteq "], ["⊊", "\\subsetneq "],
        ["⊃", "\\supset "], ["⊇", "\\supseteq "], ["⊋", "\\supsetneq "],
        ["⊄", "\\nsubset "], ["⊈", "\\nsubseteq "], ["⊅", "\\nsupset "], ["⊉", "\\nsupseteq "],
        ["=", "="], ["≠", "\\neq "], ["≈", "\\approx "], ["≡", "\\equiv "], ["≅", "\\cong "],
        ["≃", "\\simeq "], ["∼", "\\sim "], ["∝", "\\propto "], ["≜", "\\triangleq "],
        ["<", "<"], ["≤", "\\le "], [">", ">"], ["≥", "\\ge "], ["≪", "\\ll "], ["≫", "\\gg "],
        ["≺", "\\prec "], ["⪯", "\\preceq "], ["≻", "\\succ "], ["⪰", "\\succeq "],
        ["⊥", "\\perp "], ["∥", "\\parallel "], ["∣", "\\mid "], ["∤", "\\nmid "]
      ]
    },
    {
      name: "Операторы",
      items: [
        ["∑", "\\sum_{i=1}^{n}"], ["∏", "\\prod_{i=1}^{n}"], ["∐", "\\coprod "],
        ["∫", "\\int_{a}^{b}"], ["∬", "\\iint "], ["∭", "\\iiint "], ["∮", "\\oint "],
        ["∂", "\\partial "], ["∇", "\\nabla "], ["√", "\\sqrt{x}"], ["a/b", "\\frac{a}{b}"],
        ["∞", "\\infty "], ["±", "\\pm "], ["∓", "\\mp "], ["×", "\\times "], ["·", "\\cdot "],
        ["÷", "\\div "], ["∘", "\\circ "], ["•", "\\bullet "], ["∗", "\\ast "],
        ["⊕", "\\oplus "], ["⊗", "\\otimes "], ["⊖", "\\ominus "], ["⊙", "\\odot "],
        ["†", "\\dagger "], ["‡", "\\ddagger "], ["★", "\\star "]
      ]
    },
    {
      name: "Греческие",
      items: [
        ["α", "\\alpha "], ["β", "\\beta "], ["γ", "\\gamma "], ["δ", "\\delta "],
        ["ε", "\\varepsilon "], ["ϵ", "\\epsilon "], ["ζ", "\\zeta "], ["η", "\\eta "],
        ["θ", "\\theta "], ["ϑ", "\\vartheta "], ["ι", "\\iota "], ["κ", "\\kappa "],
        ["λ", "\\lambda "], ["μ", "\\mu "], ["ν", "\\nu "], ["ξ", "\\xi "],
        ["π", "\\pi "], ["ϖ", "\\varpi "], ["ρ", "\\rho "], ["ϱ", "\\varrho "],
        ["σ", "\\sigma "], ["ς", "\\varsigma "], ["τ", "\\tau "], ["υ", "\\upsilon "],
        ["φ", "\\varphi "], ["ϕ", "\\phi "], ["χ", "\\chi "], ["ψ", "\\psi "], ["ω", "\\omega "],
        ["Γ", "\\Gamma "], ["Δ", "\\Delta "], ["Θ", "\\Theta "], ["Λ", "\\Lambda "],
        ["Ξ", "\\Xi "], ["Π", "\\Pi "], ["Σ", "\\Sigma "], ["Υ", "\\Upsilon "],
        ["Φ", "\\Phi "], ["Ψ", "\\Psi "], ["Ω", "\\Omega "]
      ]
    },
    {
      name: "Буквы / Шрифты",
      items: [
        ["𝒜", "\\mathcal{A}"], ["ℬ", "\\mathcal{B}"], ["𝒞", "\\mathcal{C}"], ["𝒟", "\\mathcal{D}"],
        ["ℰ", "\\mathcal{E}"], ["ℱ", "\\mathcal{F}"], ["𝒢", "\\mathcal{G}"], ["ℋ", "\\mathcal{H}"],
        ["𝒥", "\\mathcal{J}"], ["𝒦", "\\mathcal{K}"], ["ℒ", "\\mathcal{L}"], ["ℳ", "\\mathcal{M}"],
        ["𝒩", "\\mathcal{N}"], ["𝒪", "\\mathcal{O}"], ["𝒫", "\\mathcal{P}"], ["𝒬", "\\mathcal{Q}"],
        ["ℛ", "\\mathcal{R}"], ["𝒮", "\\mathcal{S}"], ["𝒯", "\\mathcal{T}"], ["𝒰", "\\mathcal{U}"],
        ["𝒱", "\\mathcal{V}"], ["𝒲", "\\mathcal{W}"], ["𝒳", "\\mathcal{X}"], ["𝒴", "\\mathcal{Y}"], ["𝒵", "\\mathcal{Z}"],
        ["𝔤", "\\mathfrak{g}"], ["𝔥", "\\mathfrak{h}"], ["𝔭", "\\mathfrak{p}"], ["𝔮", "\\mathfrak{q}"],
        ["ℓ", "\\ell "], ["ℏ", "\\hbar "], ["℘", "\\wp "], ["Re", "\\Re "], ["Im", "\\Im "]
      ]
    },
    {
      name: "Скобки / Системы",
      items: [
        ["{⋮", "\\begin{cases} a_1 x + b_1 y = c_1 \\\\ a_2 x + b_2 y = c_2 \\end{cases}"],
        ["(∶)", "\\begin{pmatrix} a_{11} & a_{12} \\\\ a_{21} & a_{22} \\end{pmatrix}"],
        ["[∶]", "\\begin{bmatrix} a_{11} & a_{12} \\\\ a_{21} & a_{22} \\end{bmatrix}"],
        ["( )", "\\left( x \\right)"], ["[ ]", "\\left[ x \\right]"], ["{ }", "\\left\\{ x \\right\\}"],
        ["| |", "\\left| x \\right|"], ["‖ ‖", "\\left\\| x \\right\\|"],
        ["⟨ ⟩", "\\left\\langle x, y \\right\\rangle"], ["⌊ ⌋", "\\left\\lfloor x \\right\\rfloor"],
        ["⌈ ⌉", "\\left\\lceil x \\right\\rceil"], ["→x", "\\vec{x}"],
        ["…", "\\ldots "], ["⋯", "\\cdots "], ["⋮", "\\vdots "], ["⋱", "\\ddots "],
        ["′", "\\prime "], ["°", "\\degree "], ["∠", "\\angle "], ["△", "\\triangle "]
      ]
    }
  ];

  global.SCSSymbols = {
    categories: SYMBOL_CATEGORIES
  };
})(window);
