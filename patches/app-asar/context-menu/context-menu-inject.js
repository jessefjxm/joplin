/* Joplin local mod: native note-list context-menu icons.
   Called from the patched NoteListUtils.makeContextMenu before popup. */
;(() => {
  'use strict';
  const data = {
  "window-restore": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABDUlEQVR4nO2VLY7CQBiGHya1SEL2DmA4A8mKEShcBeeoWsycAzEOtWIUd1izdRwAg9sDzKbJiIafzk9biuiTjOn3877z9UsLIyMDMwlNlHmxAg7AIqbOYYES2BmtfuoBEdGkEl8miONqlq4HqQYWCcLeHiKiOOXm3h5ZRPE+MO8D2ADzJEddIPNiChyBz9uY0WrSOAHZ0bYDW+Dsm4Toa9uNVn/At69A9LztF19i9uBZ/eYzo9U1RFHmxRo4PejRiGgKhoo7YnLDDLyCrCko86La6l4RfQuMBm6wQ7+Css3PqA31T/TrDBitvoDqPEUwMOIdDdgO+to2BsoODJRtDOyA38RJWFd7t+0jb8s/0lIz8cX+zXQAAAAASUVORK5CYII=",
  "pen": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABN0lEQVR4nO2UsUoEMRCGvwuCnY3XiTb2PoC1hRjwBYyFYKelFqaVS6PXqa0i8RECFmLpGwg2VqKdD2AjkuLgXJPd2zOJFvvDNsOw38fM7EKXLn+cXo6XSqV3gWPgEzhy1lwXE5BKHwAnlfK+s+Y81C8KwH3OpNJ7WScgle4DT8B8TduOs+Yq+QSk0lvAB7AGvNe0DqsFkWjsFrgFnhskZqXSIpmA/L7z1QkkBs4a/2X8/gZk/OAegHVgGbgbu4lTZ81htbmXGB6TuAzBpxKYAF6VmHPWvMaaRCb46Ca26+CtBFrCRzu/aGoSGeHBnbcWkBnhjQK54bUCJeBRgVJwnx//Aan0BuBKwH1CE1gpBY8JLJWCxwQWS8GnFUgGjwkslIL7zARq98Am8Aa8jD2PzpqblPAu/yJfq/N62wZep58AAAAASUVORK5CYII=",
  "tags": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAByUlEQVR4nO2Uv08UQRiGn90GOukMIcFESbAAQvgHQBMCZhq4egoTKiqop7BcSkrotNjWaLMoFf4FNjaCQnH+oqQhgQozybeX4Zx1Z5a90Nxb7Mz3XrLvc983szDUUPesxD6UNgvAG2Cm9Gr0Fdgs8uyT0mYSOAIeu34oQCqrDZ8NDLd6CnxQ2qwUedYFloAz148FmCFeo8B7gfgBLAKnrh8DkDjeZ2AOGAO2gZtAiJ/Sie8xEIl9KG3ckLkiz76UhdLmLdCpec8VsFbk2aHSZgKwZ2DK9es64KpbU9d14peM41tIJ1KP97LcKG0eAOsBAP0Qv2UcJ3UQiWcEdv9O/rkNf0Sc3HGMyxWdrhpHWgHVkQMYG97fiT/AM+C4qhNpg4AmEM+Bcx9EOiAAF2JJzsSrfn/QAGXYnuwPfH4qhp3RoPRQ1kufn0qxCVwPCGBf1nmfn5SV0mbVzgYYaTH8NbAhe3v9ll2/yLOb3hko8uyjvactdqIXAuz6wm1x6xC2CNELUdrY8C1f+D8ALUH0h29XhXsB7ggRFV4J0BAiOvy/AJEQjcJrAQIhGocHAdRA3Ck8GMCBeCGf7Qtgxwl/Ir/d8kPfPRT3qb9IPP7x4HPKKAAAAABJRU5ErkJggg==",
  "exchange-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA80lEQVR4nO2U0QnCMBRFb4MrKPjvFIIO0KyQMRRtfoo/saBjZIV0AAWXcQilEkHa2ETpa6Hk/BTSR+8hfVwgEomMFS7kggu58s0xQocbgAsXcjeUwNQ+izYJhn74KpHUD7iQBkBKJLI1Wp19N5CCjrx+wBxDJaHAwfsLuoIL+agdZUarYqglzFzhQQJVmVSl8kfo3RdeMfGE7wEc7cdmPwosAcyNVte2oSQg/IXRimRfWEg4JYkjfAPgRJRXGq247wZy0NEoORZSFh3SKLnENcWFzACoz7Nel9BoVS2gpAgMEnBIvEulc1jbSyuxtqUSiYyTJ45XQEmbFj4PAAAAAElFTkSuQmCC",
  "folder": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAqUlEQVR4nO2RsQ3CMBBFn10xTGhYgsINA7jIHB4gc1BkAJoULEGDh6EzsuQChQQsYWMk7pXf8t3TfRAE4d9R88BYtwOOQLf0nrgBh2kczp8K6IUsLt++WB7ZACdj3b6GQJf5t4iEmgfGukB54kwP9NM4XN5doAYq1RrrpYXAar2a76JaCzyhaYwWAaSCxuhfFAgV94UcAV9RwOcI9MC18CVCmhlnC4LAI3csZBtiO6uM4gAAAABJRU5ErkJggg==",
  "copy": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA6ElEQVR4nO2VPQoCMRBG3wZBxNOIvSA2YhAsLXKSFNrlGFYpLAWJreKdLGxUFiwk7l9WJQh5TWDyZeaDmTCQSEQmCxFLpR0wq9I4azKp9AoYAEtnzbVKL0IM1BX38i6AnVS6+00DoUzrTAh+T25iW3bZKQpKpcfA6GVGTs6aU0BRX3sLMgDsgX5N0kKk0jNnzaGpvlMS94uH4KTS70FrslgzUIkgMiIZILUgMiIZILWgGb3neaEdl9Bl5DORSuftmntrugl34PypgSGwAdbOmiNfJCsKSqVz160oW7t/9wsOLfO1fZcgGg9Phi56Dqf/WAAAAABJRU5ErkJggg==",
  "trash-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA90lEQVR4nO2WvQrCMBRGj8F3cKijoOij9BW6iJP4Bl3UpbubIDp1d+qbiBbRTcXdXSXQoYRWTY1/mLPd3i/3fuSSpGCxfJiSjtj1fKnvANWM9A6YRmFw0alZ1hEDbWByI38GZk/vgOv5K6CBOZZRGLSyEiJngcnmkmZeQuR8Xxs2EPNzp8D1/AHQN9BjGIWBrKU1grchfslAF+il4g3gANsbGqMGYnmeU/E+CoNDcgPmaYwaeAniNWWtgccRfBhhDfDvIyhraOvK6+m4nl9R/g9VzVMGzko8VuIacLyjyarz8AgWmGFR1MAcGAGngo1PyXpZx/K9XAF0Hiw5hA7bmgAAAABJRU5ErkJggg==",
  "link": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAC5klEQVR4nO2WSWhVMRSGvz7rgLYqohXFARxK61QoWBAUx0oxCM4DZqug0I3iJogLCxEE3biw1G6EFAecQIJWUVERFVGoKGoVN86I4tQ6DwRSiOH2+vqs6KL/5t17zrnn/1/OOUmgC134x8jrjCRCqhnAamAqMBhoAW4DR4Baa3TLXxEgpOoN1AMrU8KeAEus0Zc6VYCQqi9wApiSRfgnYLY1+mKnCBBS9QdOApMj10e/9AXA2Mj33Nms0e9CYyYH8gHA6QTy3UCRNbrcGl0MTAeeBX7XG9VxvkwHyfsAp4DyyLXZGr0m/HfW6POu9lHcgj8SANQmkG+wRtckBfua3w9MxTkLEFJNAlYFph/AOmv0DiHVQCHVsHY+/RY898xZALA0atpt1uhdQqoyoAm4I6RaFokeAowJTI86JEBIlefr7jA+cu8UUvUAjgNDARfXIKSqDGOAbsH7mZgjP4XcfbjP13w04DadEC/9uBVG+eqFVCXAfGBx4PvuBf1+BYRUbqn3+C4e5Xe8p1HYHGv0K6ACeBzYRwCLgBdR/FZr9M2sBABbooar8LMfolZIVWqNdhvP2sg3C7gSvDe4UU0iyosNQqoJvqlCccuBY8BdYHhgfw+MBFqBD4G90RpdJaR6AFwDVlijw2lI7YHqiPyQNfqAF+dOPBs01lsvoijK0Xb6TXTirNFuZBORSbC55WvD13D7tEY3+tK0+lNunjX6c8IWe8vHt6SRtycg3FCardG/NJ81ej/gurzMGt0kpHL13xiEOMKDZIn8BNsXoFeKQCfiofsVUq0HtkduY42+ka2ATIKtOXguEVIlnvdCqk0J5NcTJqLDAo5G74eFVNMC4kIhVR1Qk0BemXb9ynYM+wH3gEGRy42gSz4uKFEbrgJzrdGvO0KeKMCLmOlmGeieRY7LQJU1+g05IJNktEafdcvpr1Fp2OvvejmRO6TeCYVUBb6pFgKl/kByoi4Addboc7kSd+G/wU/WSd+pWAB1rQAAAABJRU5ErkJggg==",
  "external-link-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABmElEQVR4nO2VuUpEMRSGv4lTu7yBoKC4NO72bhiwtbkub2B/C9EmvW9gEbGzkQguD+DeKAqCYGnn0ljpSJh7QYbM3YyoMH8VTpLz/Sc5IdBQQ7+sks9kMgjbgDOgo86SPaOV/BoQPg0ALUB7wvxsbUD4pButHoAl4CPrnnJtQAbhALAJ9CVc0TuwYLTadpjYkkHYCawVMkAV3p+yrwnock1EBayQUcIRs5WnyR7xnQM+CBwBthkpegKleGC0yvxKIvhhDfwJ2ABW6/WbyApIgQ85KrfwCaPVOrAY9c29dwMyCIejyltr4JNGq8u4MQHbmHZt6hVklgzCEeAgev+xniP4heOJ4u0EZA54kkRB+KgD/gJMGa3O8+QSBeBjCXD7D/BjBmQVvg80O+CneeG5DMggHHfAX4HponCrPK9gpw78pI7hW6AbuDFa9fq4gjMH/DhhvYVb9SQlFTkMzAO7wCMwkwL3fwVGqzdgDs8SvhP+OwNlR6wSf8kyCO34u6rkPYFrD9DM+YQjtgxcpTnPoEqUx+Zr6O/qE49weVuzhl9AAAAAAElFTkSuQmCC",
  "file-export": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABNElEQVR4nO2VLUsFQRRAzw4bXrD4G/wRVhVB8WYRYcILBqN5iloGm9EmhgGNliv4K1QwKQgGg0VMgkl5YWV5qG93dtZBeCfNwv04zM7cgSlTMlNUC7FOgbUGOfsa/J5Y9wJsavCXXQRMbd2keZ1Z4FysW0klEMOgq4SJTUwlYRIIdJIwiQQqidO2SWVsNw3+6wZ1wUTkLIp1M/QwBz5SFGy7M4bMmD6Li3VnYt16NgFgAxhJDHMJVD2OxbptMp6BAjgS63a6zoE5Df7ht4AJt+lQrBto8AdRO6ATmjdkS6wrYufACfDYotnu2PcdsKTBP8X+gmGbQSTW1QVugWUN/jnHIbwCFsabj4h+jBryDlwDqxr863cBZc8C88C9Bv/2U0DZZ3cN/uZfPUYXCeqlqDGFP+UTZilS99TDGQwAAAAASUVORK5CYII=",
  "lock": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABTElEQVR4nO2Tr0sEQRSAv12tdwjeH6DBpHhFk8k8FhVMgx4Gq+b5A+aiCharDBcENU20GgSDuv+AdsVglZWFFZbh1ps9R/bCfmV4j/fefMwPaGiomahqg5BqG9gDVoFZ4A24By6s0Vf/JiCk6gCXwPovZbfAjjX6PaiAkKoN3AGLHuVPwJo1+tNnduxTBJwO2fwDeMjXIsvAiedcRgoIqeaBXSetgI41eiVb87hIT0g15yMw7VGz4YieW6P7P4E1+gvo5xse5OmpvO8sxBUsOPGgpG4wom9sgZYTv5bUvThxO5RA5DNo3L6YmomGJYVUWX4TWAK2gK7zJd2vlzEDHBbiR+AaSIAba3Ra5RccO8OKlOVdugXxTPqoyhXsE5bSebHny/8rrYl9hHEjQHMFNRNPqkAaeJ+0qkASWCCpKtADngOcRJrPyeY1TCbfhPdALDf8JOsAAAAASUVORK5CYII=",
  "folder-open": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABPklEQVR4nO2VL0sEQRjGf7dssFi9bDGtIBr8CBfWoH2jwSCKYHEPFQ0TbCIWBRWZD2DwDRaxGDyTzc9wJrUICiuDezAc59xxziDo/tLDOzv7PLzzDyoqKv47tY5Is3waOAMSu97FGzAvWl35ChBZ2phPOswNI8BFmuWNEAGSAed4DVHriDTLC/zyCpwAa6JVMUgHfDMKrAILro8iwpP8doDINRj3mfwIXANPPwhwM0yAd2BZtDoiMPE39XXgOM3yHWAJGPPoKaLVnCtACzgod/AW/plybZACWAHqwC5h2HQFOBet7oC98hz7plVe+T1vwhdgAhgHbvu8CcNgujsrWt3bxdjSpuVt4DKAueG029xgL8E+sAjMBDB/BjZ6DUSW/gDMsQtBU7RqOwPI14v14NnYmG6LVoee/1tR8Yf4BNU4RiLYGt5VAAAAAElFTkSuQmCC",
  "file-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA3UlEQVR4nO2WPQoCMRCFn2ELCxvBW3gKK8FpbYRp12ZvMJU2OYS2ASvBJsKW3mHP4RUUC8Eqm10yBCSvzcu8jxnyAxQVZdYktEgsHsAmos7RO3sglieAnXe2jQUwPesx4b+aA7gRyzoVwBhNh0CYUREJIYwSQDSEUQT4QlxChiplmnc2eKo0O7AilpnGPfCCcmcMMsvkBqgG+s/e2X3IQCwnALUWQE0s0cU1ADoA1x7PFsBSC+DxefVCBmJZaAI0xNIM3JMUoCsjoMQjMCmLFYC/HME9QUb0F70IOfQGX+w0WRulGpMAAAAASUVORK5CYII=",
  "check-square": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABM0lEQVR4nO2UoU7FMBSGv9vg7hvwAKh7DQ+AIiGhCl9xPQhIUHuAWoIgWETNdQiKIxDMEgSGvQlgGWkykmWsoU3LnenndnL6///OdgqFQmFiZmNFqapd4AZY+HoCaYEGWFmjX8cahOegM18mmtOdX3Z6xARYJBoH6wlPPfXNg/UEEyP+QfMFuJwqQA3sW6NPgfNNB6iBA2v0e/e8Br42FaDum0tVbQMPIfoiQPwDOAKuI8wfgZ2Q5FsBN5m0Rj8Dt1JVbqTHucwdIqbHGn0CXOUyDwngLpA7qaq9QYizHOY/Br+QqnKj7/MJHHafYtgbZG6NnqVswRy4708ixjzXGs77IXKYxwboh3A33VOqueOvNfSFuCATwlMf/oSptLEBmswBmtgAK+AtwyTaTsfpFQqM8Q3s0l/1i+dFNQAAAABJRU5ErkJggg==",
  "file-code": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABwElEQVR4nO2Wz0sVQRzAP27vEJagINoPBKGDeFAkhS5GNyO/EXUMvtBVeBdBRZiTD2oU6aJgh+giDHi0oBGiQ5TStYsXD/UHeOgQdYiIYmAFeci+fe7se5f3Oezs7ndmvh/Yme8sdOjQZrqygqLGA7M55ql5Z1dEzXfgsXf2XV6BpEE8T/LT9AGvRc3dWALn4WIzEsm5UkSUSEoSyC2RlChwIrGT1aESKdGlcPHOZu6qMgXmRE1of50VDFu0bIHLwGJGfKVda6AhCcX5AKwDx+0S2PLOLgOHrRL4cur+D/Be1PQAt+tipQi8ACaBZ+nzvnf2BzADbHtnb2YtuKICq97ZKtAL3EnfhdMycB+4JWqueWdrwDzwL6bAc++sETWh4OwD0ycCoiYUn3vAGPBZ1Ax4ZzeApZgCj0TNsHc2FJpN4C/w1Tt7BEwBg2m/V97Z4yABaEyBG8CBqBn1zr4EFoC3aUzSds07+1TUDAGfgImYAoHrYWJR8xCo1n3/wBNR8yCIAiPkpEJz9AO7wE/go6i5AoSVH7gKvGlVIfqW1v/wy9b0CRjjMBpPS+9vCpIUGHsB6C5bYK9ogkhzdKA0/gM11m4T5yFHXAAAAABJRU5ErkJggg==",
  "share": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABxklEQVR4nO2VPWgUQRiGnyxnEUklaBpBtAjYSEiRH4gQQVQYQdSACIMkpPGKVHZTRNNMnS6tyleIsZ0QSeBQELUQgsVBCoNNCpMiIdoYEiIjIxzLbnY32TubfWCZnXdmvu+d3fmBioqKklDaDCptuouOi0pKPgl8Br4obS523ABwIZSXgU9Km6FOG2jlHNBQ2tzjPxnw+LWwoLR5QgZdFERp0wNcAnqBM8Bp4L5vShkyD0w7sQfHMqC0OQXcCQnGwv8uanwReODE/sptQGnj2+rATJjtSVkFbjuxG61i7YhZL4SZl0U/sBJ2SuYinCs5+T9+xoUoLihtrgCP25C8AdzINABMFNyeh8B+Rp+XwE0ndifeUEvofP2IQGvAG3/aAd+AjfBZn4YniWdO7GxawFqCdj5B887rTuyrpCBKmyR5D5hyYiUteZoBf9DEeejELpGfbeCuE/suq2OUoP2I1ZsFk68DI3mSpxn4EKt/zRGnGcqPwLAT69cKxzXwIlb/nRXEiX0d7odRJ3aLAnQliUqb98DVUH3rxN6iTUQp+iNgN7wPtCt5qgEn9jswDvjb66zSpq+jBjxO7DJwDXgObP4VKyoonz/GJGydNpSYfgAAAABJRU5ErkJggg==",
  "file-pdf": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABd0lEQVR4nO3WsWvVUBjG4achpQXBUmkRHFzddOjsZlFI6SSoEPofFAo6ZaoO2RycuihUDDg4tCgRdBZ0ErVboUvBgkuhKDp0UApHuINebtITstwXkgzvl/P+8p1zwmGssXrWxP+MLC9SfMDCCOM8qqtyLcuLQ9ypq/LNqADJEO/8iOGDmsV2lhfXYwBMaKfpJhBJy5BoEElHACNDJB0C/IV4PqwgjRR05uRWV2XjdZNGAsizvPiBo3+ZdVWudw0wjbUh/noXa2AD83h2ijGcBuAd7uFFXwBz4Vd9ti+Ay3VVbuNKXwDnwnOvL4CNLC9W8CRMRSulLd/7hAO8DTthEXfxE5O4gatdduABVvEUu/hVV+X9sCO+YhnHXQAc42FdlVso8BI3sZ/lxatwfngfAE46EXUKDnAbO1leXMQXzAz4F7DU8IM0AbiFKXwPrR4Mb62kQe0lfMYmromktEHt43BFVTLE+x07rCnAN3yMkPE6whhj6Ux/ABHYS+mPmhayAAAAAElFTkSuQmCC",
  "undo": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACT0lEQVR4nO2WT4hNURzHP/OMmrCwmPFfKH9KzZYsLZCOKUSik6yYDZlIOQsLcRIrSpiN6KCUxahfFKUsiLCx0BhJjUwkJSWkeTq9++rM7dz37nvveiXzrVv3nPvr9/uc3/nd3zkwqf9dHekJpU03MAMYB0bF2fLfBOiMzI0CXcn7DuBmBHI2sASYD3jAD8AbcfZzEQBdwfu0IKjPSj+wDVgVyd640uYJcAMYFGd/5gEo5TFS2uwBRoAzwOrY1iW+1gDngGGlTV8RACWlzUXgMjCH/FoEDCltTKsAJ4B9qbm7wG5gRVKsM4FeYAB4Fdj5LJ1U2hxr9C8oZ9gOA3vF2YdZzpQ2U4ADwOmgvry/7eLsrVYAngEbxNkvNRYT+tgI3A4gxoCl4uz3ZgFi6hdnL0W/VPzsTwqyqqPi7Kmm/oIMzaW2zgMvg/GumFEpMpc3A75TZkqc9d8Hg6lepc2CPI2oD+ipE9xD3ssBeT81Xg68rwkgzgrFaUIwYFaRNdCMyu0GWJgaj7UbYF1q9SNtA1CVrhi28efibFszMACsDMbXWjmOe5Q20/NGVtpsBcKu9w64ELPtyOHM/7sPgB/ATnH2aQ3bqcAR4HiwON+QNomzdxoGUJWr1wtgXlBIQ8B14DHwKbk1LQbWJzcmf1ULdVCcPZsVo7MWAOBPr7cBgAfenDz19Bs4JM6GB1JjNSDOfgPWAhb4RX699hmpF9yrbg1UpbTxTeUwsCXSYKorfgRcBa6Is35MYQChlDbLkn3vTrbpo7+OibNfJxhO6l/QH6Hrn1JnYLTEAAAAAElFTkSuQmCC",
  "times": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABVElEQVR4nO2UPUoEMRhAn6MH0DMI9iJiIdi42gRFCwthWFCs7GznAHMAEaxUkIBgJUoafxrBQkTsRcEbaGOnq0QyzbjJt0MWLMzrdpKd93b5EkgkEv+dAWmDyotRYAk4M7p8FPZmQA58AEdGl19RASovxoErYAR4A1pGl/cB+QHQdo/2gQ0pIhMCj53cMgxcqryY6EFuWQdWhfcjBQzVPv+K8Mh932+8YQW4cOJ6RAt4CMgPAd2PIZwEzmsRuJm4BhY98jWjy050gBBBjNwizcAPRpd3wLz71X2TW3r6BypUXkwBN8Bgl+VTYLmJ3JI1kNu9mx65ZQaw9wZ9D1Dho4Z0T0QFqLD8MzYii5DbgZvuMpiNIjJhfScgt9N+6zkdVcRYbEA7IO8IR9RGLMQG7IXkFZ6IV+AkNmAL2Abegd3QJeMi5oAX4AmYNbp8lgISiQR/zTcnsXyeDxfaagAAAABJRU5ErkJggg=="
};
  const cache = {};
  const byCommand = {
    openNoteInNewWindow: 'window-restore',
    startExternalEditing: 'pen',
    stopExternalEditing: 'pen',
    setTags: 'tags',
    toggleNoteType: 'exchange-alt',
    moveToFolder: 'folder',
    duplicateNote: 'copy',
    deleteNote: 'trash-alt',
    convertNoteToMarkdown: 'file-code',
    showShareNoteDialog: 'share',
    exportPdf: 'file-pdf',
    restoreNote: 'undo',
    permanentlyDeleteNote: 'times',
    openContainingFolder: 'folder-open',
  };
  const byLabel = {
    'Switch to note type': 'file-alt',
    'Switch to to-do type': 'check-square',
    'Copy Markdown link': 'link',
    'Copy external link': 'external-link-alt',
    'Export': 'file-export',
    'Toggle note confidential status': 'lock',
    '切换为笔记类型': 'file-alt',
    '切换为待办类型': 'check-square',
    '复制 Markdown 链接': 'link',
    '复制外部链接地址': 'external-link-alt',
    '导出': 'file-export',
    '切换笔记保密状态': 'lock',
  };
  const getIcon = (name) => {
    if (!name || !data[name]) return null;
    if (cache[name]) return cache[name];
    try {
      const remote = require('@electron/remote');
      const icon = remote.nativeImage.createFromDataURL(data[name]);
      // Native right-click menus render icons at the image's natural size.
      // Keep the source art at 32px but display at Chrome's native-menu size.
      cache[name] = icon.resize({ width: 16, height: 16, quality: 'best' });
      return cache[name];
    } catch (e) {
      return null;
    }
  };
  const apply = (menu) => {
    if (!menu || !menu.items) return menu;
    for (const item of menu.items) {
      if (!item || item.type === 'separator') continue;
      const iconName = (item.id && byCommand[item.id]) || byLabel[item.label] || null;
      if (iconName) {
        const img = getIcon(iconName);
        if (img) item.icon = img;
      }
      if (item.submenu) apply(item.submenu);
    }
    return menu;
  };
  window.__joplinApplyMenuIcons = apply;
})();
